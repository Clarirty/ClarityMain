import { gradeSubmission } from './diagnosticGrading.js';
import { diagnosticError } from './diagnosticErrors.js';

/**
 * Lado de la trabajadora: ver su examen pendiente (sin respuestas correctas),
 * enviarlo una sola vez y consultar sus resultados.
 */
const latestVersion = exams => exams.reduce((latest, exam) => (!latest || exam.version > latest.version ? exam : latest), null);

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Plazo del examen. En los automáticos corre desde que la persona lo abre por primera vez (antes no hay fecha: no se le puede
 * vencer algo que no ha visto); en los manuales o antiguos, desde que se aprobó.
 */
export function examDueAt(exam, days) {
  if (!days) return null;
  const from = exam.source === 'auto_company' ? exam.first_opened_at : exam.approved_at;
  const start = from ? Date.parse(from) : NaN;
  return Number.isFinite(start) ? new Date(start + days * DAY_MS).toISOString() : null;
}

/**
 * @param {object} repo
 * @param {{ assign?: ((userId: string, options: object) => Promise<{ action: string }>) | null, audit?: { record: Function } | null, now?: () => number }} [deps]
 *   assign: entrega el examen si a la persona le corresponde y aún no lo tiene (reintento perezoso); audit: huellas de apertura y envío.
 */
export function createDiagnosticExamService(repo, { assign = null, audit = null, now = Date.now } = {}) {
  /** Las huellas no deben impedir que la persona vea o envíe su examen: si fallan, se anotan y se sigue. */
  async function trace(event) {
    if (!audit) return;
    try { await audit.record({ actorType: 'employee', subjectType: 'exam', ...event }); } catch (error) { console.error('[diagnostic] No se pudo registrar el evento:', error); }
  }

  async function getPendingExam(userId) {
    const latest = latestVersion(await repo.listExamsByUser(userId));
    if (!latest || latest.status !== 'approved' || latest.completed_at) return null;
    const rows = await repo.listQuestions([latest.id]);
    return { id: latest.id, version: latest.version, jobTitle: latest.job_title, source: latest.source ?? null, firstOpenedAt: latest.first_opened_at ?? null, approvedAt: latest.approved_at ?? null,
      questions: rows.map(row => ({ id: row.id, question: row.question_text, options: row.options })) };
  }

  /**
   * Lo que ve la persona al entrar a Evaluaciones: `ready` (hay examen por responder), `preparing` (le corresponde pero aún no está listo)
   * o `none`. Si no tiene examen se intenta entregarlo en ese momento: así no depende de que el aviso de segundo plano haya funcionado.
   * Abrir un examen automático por primera vez inicia su plazo.
   */
  async function getPending(learner) {
    let exam = await getPendingExam(learner.id);
    let state = exam ? 'ready' : 'none';

    if (!exam && assign && !(await repo.listExamsByUser(learner.id)).length) {
      let outcome = null;
      try { outcome = await assign(learner.id, { reason: 'pending_check' }); } catch (error) { console.error('[diagnostic] No se pudo entregar el examen al consultar:', error); }
      if (outcome?.action === 'assigned') { exam = await getPendingExam(learner.id); state = exam ? 'ready' : 'none'; }
      else if (outcome?.action === 'preparing' || outcome?.action === 'held') state = 'preparing';
    }

    const dueDays = await repo.getCompanyExamDueDays(learner.company_id);
    if (!exam) return { exam: null, state, dueDays };

    let firstOpenedAt = exam.firstOpenedAt;
    if (exam.source === 'auto_company' && !firstOpenedAt) {
      const opened = await repo.markFirstOpened(exam.id, new Date(now()).toISOString());
      if (opened) {
        firstOpenedAt = opened.first_opened_at;
        await trace({ actorId: learner.id, companyId: learner.company_id ?? null, subjectId: exam.id, action: 'exam_opened', details: { due_days: dueDays } });
      } else {
        firstOpenedAt = (await repo.getExam(exam.id))?.first_opened_at ?? null; // otra pestaña la abrió a la vez: se respeta esa hora
      }
    }
    const { source, approvedAt, firstOpenedAt: _unused, ...visible } = exam;
    return { exam: { ...visible, dueAt: examDueAt({ source, first_opened_at: firstOpenedAt, approved_at: approvedAt }, dueDays) }, state, dueDays };
  }

  async function submitExam(userId, examId, answers, { companyId = null } = {}) {
    const exam = await repo.getExam(examId);
    if (!exam || exam.user_id !== userId) throw diagnosticError(404, 'EXAM_NOT_FOUND', 'No encontramos ese examen.');
    if (exam.status !== 'approved' || exam.completed_at) throw diagnosticError(409, 'ALREADY_SUBMITTED', 'Ya enviaste este examen.');
    if (latestVersion(await repo.listExamsByUser(userId)).id !== exam.id) throw diagnosticError(409, 'EXAM_NOT_AVAILABLE', 'Este examen fue reemplazado por una versión más reciente.');

    const rows = await repo.listQuestions([exam.id]);
    const graded = gradeSubmission(
      rows.map(row => ({ id: row.id, skill_id: row.skill_id, skill_name: '', options: row.options, correct_index: row.correct_index })),
      answers,
    );

    // Se reclama el envío antes de guardar respuestas: si dos envíos llegan a la vez, solo uno pasa de approved a completed.
    const claimed = await repo.updateExam(exam.id, { status: 'completed', completed_at: new Date().toISOString(), correct_count: graded.correct, total_count: graded.total }, { whereStatus: 'approved' });
    if (!claimed) throw diagnosticError(409, 'ALREADY_SUBMITTED', 'Ya enviaste este examen.');
    try {
      await repo.setAnswers(exam.id, graded.perQuestion);
    } catch (error) {
      await repo.updateExam(exam.id, { status: 'approved', completed_at: null, correct_count: null, total_count: null });
      throw error;
    }

    await trace({ actorId: userId, companyId, subjectId: exam.id, action: 'exam_submitted', details: { question_count: graded.total } });
    const skills = await repo.getSkills(graded.bySkill.map(skill => skill.skill_id));
    return {
      correct: graded.correct, total: graded.total, percentage: graded.percentage,
      bySkill: graded.bySkill.map(skill => ({ ...skill, skill_name: skills.find(item => item.id === skill.skill_id)?.skill || 'Competencia' })),
    };
  }

  async function listResults(userId) {
    const completed = (await repo.listExamsByUser(userId)).filter(exam => exam.completed_at).sort((a, b) => b.version - a.version);
    if (!completed.length) return [];
    const rows = await repo.listQuestions(completed.map(exam => exam.id));
    const skills = await repo.getSkills([...new Set(rows.map(row => row.skill_id))]);

    return completed.map(exam => {
      const bySkill = [];
      for (const row of rows.filter(item => item.exam_id === exam.id)) {
        let entry = bySkill.find(item => item.skill_id === row.skill_id);
        if (!entry) bySkill.push(entry = { skill_id: row.skill_id, skill_name: skills.find(skill => skill.id === row.skill_id)?.skill || 'Competencia', correct: 0, total: 0 });
        entry.total += 1;
        if (row.is_correct) entry.correct += 1;
      }
      return {
        id: exam.id, version: exam.version, completedAt: exam.completed_at, correct: exam.correct_count, total: exam.total_count,
        percentage: exam.total_count ? Math.round((exam.correct_count / exam.total_count) * 100) : 0, bySkill,
      };
    });
  }

  return { getPendingExam, getPending, submitExam, listResults };
}
