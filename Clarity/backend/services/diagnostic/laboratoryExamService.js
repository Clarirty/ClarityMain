import { z } from 'zod';
import { generateExamQuestions, DiagnosticGenerationError } from '../gemini/diagnosticExamGenerator.js';
import { buildAdaptiveHistory } from './diagnosticHistory.js';
import { planRetention } from './diagnosticRetention.js';
import { buildVersionReportPdf } from './diagnosticPdfReport.js';
import { diagnosticError } from './diagnosticErrors.js';
import { MAX_SKILLS_PER_EXAM } from './skillSelection.js';

// Los textos descriptivos (explicación, faceta, dificultad) se recortan en vez de rechazar el examen.
const clipped = max => z.string().transform(value => value.slice(0, max)).nullish();

const questionSchema = z.object({
  skill_id: z.string().min(1),
  question: z.string().trim().min(1).max(3000),
  options: z.array(z.string().trim().min(1).max(1000)).min(2).max(6),
  correct_index: z.number().int().min(0),
  rationale: clipped(3000),
  facet: clipped(200),
  difficulty: clipped(20),
}).refine(question => question.correct_index < question.options.length, { message: 'correct_index fuera de rango' });

export const saveSchema = z.object({
  examId: z.string().nullish(),
  userId: z.string().min(1),
  jobTitle: z.string().trim().min(1).max(200),
  skillIds: z.array(z.string()).max(30).default([]),
  questions: z.array(questionSchema).min(1).max(150),
  confirmRetention: z.boolean().optional(),
  createdBy: z.string().nullish(),
});

const QUESTION_FIELD_MESSAGES = {
  skill_id: 'elige su competencia',
  question: 'escribe el texto de la pregunta',
  options: 'necesita entre 2 y 6 opciones y ninguna vacía',
  correct_index: 'marca una respuesta correcta válida',
};

/** Traduce el primer problema de validación a un mensaje que diga qué pregunta y qué campo. */
function describeInvalidExam(issues) {
  const issue = issues.find(item => item.path[0] === 'questions' && Number.isInteger(item.path[1]));
  if (issue) {
    const field = issue.path[2] ?? (/correct_index/.test(issue.message) ? 'correct_index' : null);
    return `Revisa la pregunta ${issue.path[1] + 1}: ${QUESTION_FIELD_MESSAGES[field] ?? 'revisa sus datos'}.`;
  }
  return 'Revisa los datos del examen: necesita un cargo, una persona y al menos una pregunta.';
}

function describeWait(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return 'menos de un minuto';
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} minutos`;
  const hours = Math.ceil(seconds / 3600);
  return hours === 1 ? '1 hora' : `${hours} horas`;
}

const percentage = (correct, total) => (total ? Math.round((correct / total) * 100) : null);
const slug = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const toPerson = user => ({ id: user.id, full_name: user.full_name, email: user.email, company: user.company_name ?? null });
const toVersion = exam => ({
  id: exam.id, version: exam.version, status: exam.status, createdAt: exam.created_at, completedAt: exam.completed_at,
  correct: exam.correct_count, total: exam.total_count, percentage: exam.completed_at ? percentage(exam.correct_count, exam.total_count) : null,
});

const tooManySkills = () => diagnosticError(400, 'TOO_MANY_SKILLS', `Un examen admite como máximo ${MAX_SKILLS_PER_EXAM} competencias. Quita las que sobren.`);

const NO_COMPANY_CONTEXT = { used: false, reason: 'not_configured', source: 'none', hash: null, brief: null };

/**
 * @param {object} repo
 * @param {{ generate?: Function, loadCompanyBrief?: (user: object) => Promise<object>, getCompanyContext?: (orgId: string) => Promise<object|null> }} [deps]
 *   `loadCompanyBrief` devuelve el resumen saneado de la empresa de la persona (ver companyBrief.js): es lo que va a la IA.
 *   `getCompanyContext` trae las respuestas completas de la empresa solo para mostrarlas en el panel (getTargetContext).
 */
export function createLaboratoryExamService(repo, { generate = generateExamQuestions, loadCompanyBrief = async () => NO_COMPANY_CONTEXT, getCompanyContext = async () => null } = {}) {
  async function requireUser(userId) {
    const [user] = await repo.getUsers([userId]);
    if (!user) throw diagnosticError(404, 'USER_NOT_FOUND', 'No encontramos a la persona seleccionada.');
    return user;
  }

  // El contexto de la empresa mejora el examen pero no lo condiciona: si no se puede leer, se genera solo con el cargo.
  async function companyContext(user) {
    try {
      return (await loadCompanyBrief(user)) ?? NO_COMPANY_CONTEXT;
    } catch (error) {
      console.error('[laboratory] No se pudo leer el contexto de la empresa; se genera sin él:', error);
      return { ...NO_COMPANY_CONTEXT, reason: 'error' };
    }
  }

  // Lo único que sale hacia el panel: si se usó contexto y de dónde, nunca su texto.
  const describeContext = ({ used, source, reason, hash }) => ({ used, source, reason, hash });

  async function adaptiveContext(userId) {
    const exams = await repo.listExamsByUser(userId);
    const rows = exams.length ? await repo.listQuestions(exams.map(exam => exam.id)) : [];
    const versions = exams.map(exam => ({ ...exam, questions: rows.filter(row => row.exam_id === exam.id) }));
    const [enrollments, goal] = await Promise.all([repo.getEnrollmentsForUser(userId), repo.getLearningGoal(userId)]);
    return buildAdaptiveHistory({ versions, enrollments, goal });
  }

  async function runGeneration({ userId, jobTitle, skillIds }) {
    const uniqueSkillIds = [...new Set(skillIds || [])];
    if (uniqueSkillIds.length > MAX_SKILLS_PER_EXAM) throw tooManySkills();
    const user = await requireUser(userId);
    const skills = await repo.getSkills(uniqueSkillIds);
    if (!skills.length) throw diagnosticError(400, 'NO_SKILLS', 'Selecciona al menos una competencia para armar el examen.');
    const [history, context] = await Promise.all([adaptiveContext(userId), companyContext(user)]);
    try {
      const questions = await generate({ jobTitle, skills, history: history.bySkill, goal: history.goal, company: context.used ? context.brief : null });
      return { questions, skills, history, context };
    } catch (error) {
      if (error instanceof DiagnosticGenerationError && error.quotaExhausted) {
        const wait = describeWait(error.retryAfterSeconds);
        throw diagnosticError(503, 'GEMINI_QUOTA', `Gemini alcanzó su límite de uso gratuito por hoy${wait ? ` y se renueva en ${wait}` : ''}. Intenta más tarde o activa la facturación en Google AI Studio para quitar el límite.`, { retryAfterSeconds: error.retryAfterSeconds });
      }
      if (error instanceof DiagnosticGenerationError) {
        throw diagnosticError(502, 'GENERATION_FAILED', `Gemini no pudo generar las preguntas de: ${error.failedSkills.map(failed => failed.skill_name).join(', ')}. Intenta de nuevo.`, { failedSkills: error.failedSkills });
      }
      throw error;
    }
  }

  async function generateDiagnosticExam({ userId, jobTitle, skillIds }) {
    const { questions, skills, history, context } = await runGeneration({ userId, jobTitle, skillIds });
    const namesWith = status => skills.filter(skill => history.bySkill[skill.id]?.status === status).map(skill => skill.skill);
    return {
      userId, jobTitle, nextVersion: history.nextVersion, questions, context: describeContext(context),
      adaptive: { hasHistory: history.nextVersion > 1, weak: namesWith('weak'), developing: namesWith('developing'), mastered: namesWith('mastered') },
    };
  }

  async function regenerateCompetency({ userId, jobTitle, skillId }) {
    const { questions } = await runGeneration({ userId, jobTitle, skillIds: [skillId] });
    return questions;
  }

  const toRows = (examId, questions) => questions.map((question, index) => ({
    exam_id: examId, skill_id: question.skill_id, order_index: index + 1,
    question_text: question.question, options: question.options, correct_index: question.correct_index,
    rationale: question.rationale ?? null, facet: question.facet ?? null, difficulty: question.difficulty ?? null,
  }));

  async function saveDefinitiveExam(input) {
    const parsed = saveSchema.safeParse(input);
    if (!parsed.success) throw diagnosticError(400, 'INVALID_EXAM', describeInvalidExam(parsed.error.issues));
    const { examId, userId, jobTitle, skillIds, questions, confirmRetention, createdBy } = parsed.data;
    if (new Set(questions.map(question => question.skill_id)).size > MAX_SKILLS_PER_EXAM) throw tooManySkills();
    await requireUser(userId);
    const now = new Date().toISOString();

    if (examId) {
      const exam = await repo.getExam(examId);
      if (!exam || exam.user_id !== userId) throw diagnosticError(404, 'EXAM_NOT_FOUND', 'No encontramos esa versión del examen.');
      if (exam.completed_at) throw diagnosticError(409, 'EXAM_ALREADY_ANSWERED', 'Esta versión ya fue respondida y no se puede editar. Crea una versión nueva.');
      await repo.replaceQuestions(exam.id, toRows(exam.id, questions));
      const updated = await repo.updateExam(exam.id, { job_title: jobTitle, status: 'approved', approved_at: now });
      return { exam: updated, deletedVersions: [] };
    }

    const existing = await repo.listExamsByUser(userId);
    const plan = planRetention(existing);
    if (plan.requiresConfirmation && !confirmRetention) {
      throw diagnosticError(409, 'RETENTION_CONFIRMATION_REQUIRED', 'Solo se conservan 3 versiones. Confirma para eliminar la más antigua.', { toDelete: plan.toDelete });
    }

    const version = existing.reduce((highest, exam) => Math.max(highest, exam.version), 0) + 1;
    let exam;
    try {
      exam = await repo.insertExam({ user_id: userId, job_title: jobTitle, status: 'approved', version, approved_at: now, created_by: createdBy ?? null });
    } catch (error) {
      if (error.code === '23505') throw diagnosticError(409, 'VERSION_CONFLICT', 'Otra versión se guardó al mismo tiempo. Recarga y vuelve a intentarlo.');
      throw error;
    }
    try {
      await repo.insertQuestions(toRows(exam.id, questions));
    } catch (error) {
      await repo.deleteExams([exam.id]);
      throw error;
    }
    if (plan.toDelete.length) await repo.deleteExams(plan.toDelete.map(item => item.id));
    if (skillIds.length) await repo.upsertJobTitleSkills(jobTitle.toLowerCase(), skillIds.slice(0, MAX_SKILLS_PER_EXAM));
    return { exam, deletedVersions: plan.toDelete.map(item => item.version) };
  }

  /**
   * Lista de fichas (la versión vigente de cada persona). Va sin el texto de las preguntas: solo cuántas son
   * y de qué competencias; las preguntas se piden al abrir una ficha (`getExamDetail`).
   */
  async function getAllExams() {
    const exams = await repo.listExams();
    if (!exams.length) return [];
    const byUser = new Map();
    for (const exam of exams) (byUser.get(exam.user_id) || byUser.set(exam.user_id, []).get(exam.user_id)).push(exam);
    const latestOf = group => group.reduce((latest, exam) => (exam.version > latest.version ? exam : latest));
    const latestExams = [...byUser.values()].map(latestOf);

    const [users, rows] = await Promise.all([repo.getUsers([...byUser.keys()]), repo.listQuestionSummaries(latestExams.map(exam => exam.id))]);
    const usersById = new Map(users.map(user => [user.id, user]));
    const skillsByExam = new Map();
    for (const row of rows) (skillsByExam.get(row.exam_id) || skillsByExam.set(row.exam_id, []).get(row.exam_id)).push(row.skill_id);

    return latestExams.map(latest => {
      const user = usersById.get(latest.user_id);
      const skills = skillsByExam.get(latest.id) || [];
      return {
        id: latest.id, jobTitle: latest.job_title, status: latest.status, createdAt: latest.created_at, approvedAt: latest.approved_at,
        user: { id: latest.user_id, full_name: user?.full_name || 'Usuario asignado', email: user?.email || '', companies: user?.company_name ? { name: user.company_name } : null },
        skillIds: [...new Set(skills)],
        totalQuestions: skills.length,
        versions: byUser.get(latest.user_id).slice().sort((a, b) => b.version - a.version).map(toVersion),
      };
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  /** Con `hidePendingAnswers` (admin de empresa), un examen sin responder viaja sin la clave ni las explicaciones. */
  async function getExamDetail(examId, { hidePendingAnswers = false } = {}) {
    const exam = await repo.getExam(examId);
    if (!exam) throw diagnosticError(404, 'EXAM_NOT_FOUND', 'No encontramos ese examen.');
    const rows = await repo.listQuestions([exam.id]);
    const [[user], skills] = await Promise.all([repo.getUsers([exam.user_id]), repo.getSkills([...new Set(rows.map(row => row.skill_id))])]);
    const skillName = id => skills.find(skill => skill.id === id)?.skill || 'Competencia';

    const questions = rows.map(row => ({
      id: row.id, skill_id: row.skill_id, skill_name: skillName(row.skill_id), question: row.question_text, options: row.options,
      ...(hidePendingAnswers && !exam.completed_at ? {} : { correct_index: row.correct_index, rationale: row.rationale }), facet: row.facet, difficulty: row.difficulty,
      answer_index: row.worker_answer_index, is_correct: row.is_correct,
    }));

    let result = null;
    if (exam.completed_at) {
      const bySkill = [];
      for (const question of questions) {
        let entry = bySkill.find(item => item.skill_id === question.skill_id);
        if (!entry) bySkill.push(entry = { skill_id: question.skill_id, skill_name: question.skill_name, correct: 0, total: 0 });
        entry.total += 1;
        if (question.is_correct) entry.correct += 1;
      }
      result = { correct: exam.correct_count, total: exam.total_count, percentage: percentage(exam.correct_count, exam.total_count), bySkill };
    }
    return { exam: toVersion(exam), jobTitle: exam.job_title, person: user ? toPerson(user) : { id: exam.user_id, full_name: 'Usuario asignado', email: '', company: null }, questions, result };
  }

  async function getExamReport(examId, options) {
    const detail = await getExamDetail(examId, options);
    const pdf = await buildVersionReportPdf(detail);
    return { filename: `examen-diagnostico-v${detail.exam.version}-${slug(detail.person.full_name) || 'persona'}.pdf`, pdf };
  }

  async function getTargetContext(userId) {
    const user = await requireUser(userId);
    const [exams, learningContext] = await Promise.all([
      repo.listExamsByUser(userId),
      repo.getLearningContext ? repo.getLearningContext(userId) : Promise.resolve(null),
    ]);
    const latest = exams.reduce((best, exam) => (!best || exam.version > best.version ? exam : best), null);
    // El cargo actual manda al preparar una reevaluación; las versiones anteriores conservan su cargo histórico.
    const jobTitle = user.cargo || latest?.job_title || '';
    const [skillSourceRow, companyContext] = await Promise.all([
      jobTitle && repo.getJobTitleSkillSource ? repo.getJobTitleSkillSource(jobTitle).catch(() => null) : Promise.resolve(null),
      user.workos_organization_id ? getCompanyContext(user.workos_organization_id).catch(() => null) : Promise.resolve(null),
    ]);

    return {
      worker: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        cargo: user.cargo ?? null,
        cargo_status: user.cargo_status ?? null,
        company_name: user.company_name ?? null,
      },
      jobTitle,
      skillSource: skillSourceRow ? { source: skillSourceRow.source, updatedAt: skillSourceRow.updated_at ?? null } : null,
      personalContext: learningContext ? {
        goalSummary: learningContext.goal_summary ?? null,
        projectContext: learningContext.project_context ?? null,
        desiredOutcome: learningContext.desired_outcome ?? null,
        updatedAt: learningContext.updated_at ?? null,
      } : null,
      companyContext: companyContext ? {
        answers: companyContext.answers ?? {},
        profile: companyContext.profile ?? null,
        details: companyContext.details ?? {},
        updatedAt: companyContext.updatedAt ?? null,
        completedByEmail: companyContext.completedByEmail ?? null,
      } : null,
    };
  }

  async function deleteExamVersion(examId) {
    const exam = await repo.getExam(examId);
    if (!exam) throw diagnosticError(404, 'EXAM_NOT_FOUND', 'No encontramos esa versión del examen.');
    await repo.deleteExams([exam.id]);
    return { userId: exam.user_id, version: exam.version };
  }

  return { generateDiagnosticExam, regenerateCompetency, saveDefinitiveExam, getAllExams, getExamDetail, getExamReport, getTargetContext, deleteExamVersion };
}
