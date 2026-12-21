import { supabase } from '../../config/supabase.js';
import { fetchAllPages } from '../../utils/fetchAllPages.js';
import { escapeLike } from '../../utils/escapeLike.js';
import { CARGO_COLUMN } from '../people/userPosition.js';

/**
 * Acceso a datos del examen diagnóstico. Los servicios dependen de esta
 * interfaz (hay una versión en memoria en test/helpers) y no de Supabase.
 */
const EXAM_COLUMNS = 'id, user_id, job_title, status, version, created_by, created_at, approved_at, completed_at, correct_count, total_count, source, bank_variant_id, shuffle_seed, context_hash, assigned_at, first_opened_at';
const QUESTION_COLUMNS = 'id, exam_id, skill_id, order_index, question_text, options, correct_index, rationale, facet, difficulty, worker_answer_index, is_correct, bank_question_id';

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

// Los `.in()` con muchos ids hacen una dirección demasiado larga: se piden en grupos.
const IN_CHUNK = 100;
const chunk = (items) => Array.from({ length: Math.ceil(items.length / IN_CHUNK) }, (_, index) => items.slice(index * IN_CHUNK, (index + 1) * IN_CHUNK));

export function createSupabaseDiagnosticRepository(db = supabase) {
  return {
    async listExamsByUser(userId) {
      return unwrap(await db.from('diagnostic_exams').select(EXAM_COLUMNS).eq('user_id', userId)) || [];
    },

    // Los exámenes de varias personas (para saber quién ya tiene uno), por grupos de ids.
    async listExamsByUserIds(userIds) {
      if (!userIds.length) return [];
      const groups = await Promise.all(chunk(userIds).map(async (ids) => unwrap(await db.from('diagnostic_exams').select(EXAM_COLUMNS).in('user_id', ids)) || []));
      return groups.flat();
    },

    // Los exámenes entregados desde unas variantes de banco (para repartir parejo y para ver quién recibió qué).
    async listExamsByVariants(variantIds) {
      if (!variantIds.length) return [];
      const groups = await Promise.all(chunk(variantIds).map((ids) => fetchAllPages(() => db.from('diagnostic_exams').select(EXAM_COLUMNS).in('bank_variant_id', ids).order('id'))));
      return groups.flat();
    },

    // Fija la primera apertura solo si aún no tenía: una sola actualización condicionada, así dos aperturas a la vez no la pisan.
    // Devuelve el examen si esta llamada fue la primera, o null si ya estaba abierto.
    async markFirstOpened(examId, at) {
      return unwrap(await db.from('diagnostic_exams').update({ first_opened_at: at }).eq('id', examId).is('first_opened_at', null).select(EXAM_COLUMNS).maybeSingle());
    },

    // Días que la empresa da para responder el examen (null si no definió plazo).
    async getCompanyExamDueDays(companyId) {
      if (!companyId) return null;
      const row = unwrap(await db.from('companies').select('diagnostic_exam_due_days').eq('id', companyId).maybeSingle());
      const days = Number(row?.diagnostic_exam_due_days);
      return Number.isInteger(days) && days > 0 ? days : null;
    },

    // Todos los exámenes, por páginas: la API corta en 1000 filas sin avisar.
    async listExams() {
      return fetchAllPages(() => db.from('diagnostic_exams').select(EXAM_COLUMNS).order('id'));
    },

    async getExam(examId) {
      return unwrap(await db.from('diagnostic_exams').select(EXAM_COLUMNS).eq('id', examId).maybeSingle());
    },

    async listQuestions(examIds) {
      if (!examIds.length) return [];
      return unwrap(await db.from('diagnostic_exam_questions').select(QUESTION_COLUMNS).in('exam_id', examIds).order('order_index', { ascending: true })) || [];
    },

    // Solo a qué examen y competencia pertenece cada pregunta (para contar), sin el texto ni las opciones.
    async listQuestionSummaries(examIds) {
      const groups = await Promise.all(chunk(examIds).map((ids) => fetchAllPages(() => db.from('diagnostic_exam_questions').select('exam_id, skill_id').in('exam_id', ids).order('id'))));
      return groups.flat();
    },

    // Competencia y acierto de cada pregunta, sin texto ni opciones (para el resultado por competencia).
    async listQuestionScores(examIds) {
      const groups = await Promise.all(chunk(examIds).map((ids) => fetchAllPages(() => db.from('diagnostic_exam_questions').select('exam_id, skill_id, is_correct').in('exam_id', ids).order('id'))));
      return groups.flat();
    },

    // Solo el nombre de cada competencia, en grupos.
    async listSkillNames(ids) {
      const groups = await Promise.all(chunk(ids).map(async (part) => unwrap(await db.from('skills').select('id, skill:name').in('id', part)) || []));
      return groups.flat();
    },

    async insertExam(row) {
      return unwrap(await db.from('diagnostic_exams').insert(row).select(EXAM_COLUMNS).single());
    },

    async updateExam(examId, patch, { whereStatus } = {}) {
      let query = db.from('diagnostic_exams').update(patch).eq('id', examId);
      if (whereStatus) query = query.eq('status', whereStatus);
      return unwrap(await query.select(EXAM_COLUMNS).maybeSingle());
    },

    /**
     * Marca el examen como completado y guarda las respuestas en una sola transacción (submit_diagnostic_exam,
     * script 0001). Devuelve false si el examen ya estaba enviado (o no es de esa persona).
     */
    async submitExam(examId, userId, { correct, total }, perQuestion) {
      const { error } = await db.rpc('submit_diagnostic_exam', {
        p_exam_id: examId, p_user_id: userId, p_correct: correct, p_total: total,
        p_answers: perQuestion.map(item => ({ question_id: item.question_id, answer_index: item.answer_index, is_correct: item.is_correct })),
      });
      if (error?.message?.includes('ALREADY_SUBMITTED')) return false;
      if (error) throw error;
      return true;
    },

    async insertQuestions(rows) {
      unwrap(await db.from('diagnostic_exam_questions').insert(rows));
    },

    // Inserta las nuevas antes de borrar las anteriores: si el insert falla, la versión conserva sus preguntas.
    async replaceQuestions(examId, rows) {
      const previous = unwrap(await db.from('diagnostic_exam_questions').select('id').eq('exam_id', examId)) || [];
      unwrap(await db.from('diagnostic_exam_questions').insert(rows));
      if (previous.length) unwrap(await db.from('diagnostic_exam_questions').delete().in('id', previous.map(row => row.id)));
    },

    async setAnswers(examId, perQuestion) {
      await Promise.all(perQuestion.map(async item => unwrap(await db.from('diagnostic_exam_questions')
        .update({ worker_answer_index: item.answer_index, is_correct: item.is_correct })
        .eq('exam_id', examId).eq('id', item.question_id))));
    },

    // Las preguntas se borran por cascada (FK exam_id ... on delete cascade).
    async deleteExams(examIds) {
      if (examIds.length) unwrap(await db.from('diagnostic_exams').delete().in('id', examIds));
    },

    async getUsers(ids) {
      if (!ids.length) return [];
      const groups = await Promise.all(chunk(ids).map(async (part) => unwrap(await db.from('users').select(`id, full_name, email, cargo_status:position_status, company_id, ${CARGO_COLUMN}, companies!users_company_id_fkey (name, workos_organization_id)`).in('id', part)) || []));
      const rows = groups.flat();
      return rows.map(({ companies, ...user }) => ({
        ...user,
        company_name: companies?.name ?? null,
        workos_organization_id: companies?.workos_organization_id ?? null,
      }));
    },

    async getSkills(ids) {
      if (!ids.length) return [];
      const rows = unwrap(await db.from('skills')
        .select('id, name, description, skill_subcategories (name, skill_categories (name))').in('id', ids)) || [];
      const mapped = rows.map(row => ({
        id: row.id, skill: row.name, description: row.description,
        subcategoryName: row.skill_subcategories?.name || '', categoryName: row.skill_subcategories?.skill_categories?.name || 'General',
      }));
      return ids.map(id => mapped.find(skill => skill.id === id)).filter(Boolean);
    },

    async upsertJobTitleSkills(jobTitle, skillIds) {
      unwrap(await db.from('job_title_skills').upsert({ job_title: jobTitle.trim().toLowerCase(), skill_ids: skillIds, source: 'manual', updated_at: new Date().toISOString() }, { onConflict: 'job_title' }));
    },

    async getEnrollmentsForUser(userId) {
      const rows = unwrap(await db.from('learning_enrollments').select('status, created_at, courses (title, course_skills (skill_id))').eq('user_id', userId)) || [];
      return rows.map(row => ({
        title: row.courses?.title || 'Curso', status: row.status, created_at: row.created_at,
        skill_ids: (row.courses?.course_skills || []).map(link => link.skill_id),
      }));
    },

    async getLearningGoal(userId) {
      const rows = unwrap(await db.from('learning_goals').select('goal_summary').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1)) || [];
      return rows[0]?.goal_summary ?? null;
    },

    async getLearningContext(userId) {
      const rows = unwrap(await db.from('learning_goals')
        .select('goal_summary, project_context, desired_outcome, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)) || [];
      return rows[0] ?? null;
    },

    async getJobTitleSkillSource(jobTitle) {
      if (!jobTitle?.trim()) return null;
      const rows = unwrap(await db.from('job_title_skills')
        .select('source, updated_at')
        .ilike('job_title', escapeLike(jobTitle.trim()))
        .limit(1)) || [];
      return rows[0] ?? null;
    },
  };
}
