import { randomUUID } from 'node:crypto';

/**
 * Repositorio en memoria con la misma interfaz que el de Supabase
 * (services/diagnostic/diagnosticRepository.js). Solo para pruebas.
 */
export function createMemoryDiagnosticRepository({ users = [], skills = [], enrollments = [], goals = {}, dueDays = {}, learningContexts = {} } = {}) {
  const state = { exams: [], questions: [], jobTitleSkills: [] };
  let clock = Date.parse('2026-09-01T00:00:00Z');
  const tick = () => new Date((clock += 86_400_000)).toISOString();

  const repo = {
    state,
    failNextInsertWith: null,
    async listExamsByUser(userId) { return state.exams.filter(exam => exam.user_id === userId).map(exam => ({ ...exam })); },
    async listExams() { return state.exams.map(exam => ({ ...exam })); },
    async listExamsByUserIds(userIds) { return state.exams.filter(exam => userIds.includes(exam.user_id)).map(exam => ({ ...exam })); },
    async listExamsByVariants(variantIds) { return state.exams.filter(exam => variantIds.includes(exam.bank_variant_id)).map(exam => ({ ...exam })); },
    async markFirstOpened(examId, at) {
      const exam = state.exams.find(item => item.id === examId && !item.first_opened_at);
      if (!exam) return null;
      exam.first_opened_at = at;
      return { ...exam };
    },
    async getCompanyExamDueDays(companyId) { return dueDays[companyId] ?? null; },
    async getExam(examId) { const exam = state.exams.find(item => item.id === examId); return exam ? { ...exam } : null; },
    async listQuestions(examIds) {
      return state.questions.filter(question => examIds.includes(question.exam_id)).sort((a, b) => a.order_index - b.order_index).map(question => ({ ...question }));
    },
    async listQuestionScores(examIds) {
      return state.questions.filter(question => examIds.includes(question.exam_id)).map(({ exam_id, skill_id, is_correct }) => ({ exam_id, skill_id, is_correct }));
    },
    async listQuestionSummaries(examIds) {
      return state.questions.filter(question => examIds.includes(question.exam_id)).map(({ exam_id, skill_id }) => ({ exam_id, skill_id }));
    },
    async insertExam(row) {
      if (repo.failNextInsertWith) { const code = repo.failNextInsertWith; repo.failNextInsertWith = null; throw Object.assign(new Error('duplicate'), { code }); }
      if (state.exams.some(exam => exam.user_id === row.user_id && exam.version === row.version)) throw Object.assign(new Error('duplicate'), { code: '23505' });
      const exam = { id: randomUUID(), created_at: tick(), approved_at: null, completed_at: null, correct_count: null, total_count: null, created_by: null, ...row };
      state.exams.push(exam);
      return { ...exam };
    },
    async updateExam(examId, patch, { whereStatus } = {}) {
      const exam = state.exams.find(item => item.id === examId && (!whereStatus || item.status === whereStatus));
      if (!exam) return null;
      Object.assign(exam, patch);
      return { ...exam };
    },
    async insertQuestions(rows) {
      if (repo.failQuestionInsert) throw new Error('fallo al insertar preguntas');
      for (const row of rows) state.questions.push({ id: randomUUID(), worker_answer_index: null, is_correct: null, rationale: null, facet: null, difficulty: null, ...row });
    },
    async replaceQuestions(examId, rows) {
      state.questions = state.questions.filter(question => question.exam_id !== examId);
      await repo.insertQuestions(rows);
    },
    // Imita submit_diagnostic_exam: completa el examen y guarda las respuestas juntos, o devuelve false.
    async submitExam(examId, userId, { correct, total }, perQuestion) {
      const exam = state.exams.find(item => item.id === examId && item.user_id === userId && item.status === 'approved' && !item.completed_at);
      if (!exam) return false;
      Object.assign(exam, { status: 'completed', completed_at: new Date().toISOString(), correct_count: correct, total_count: total });
      await repo.setAnswers(examId, perQuestion);
      return true;
    },
    async setAnswers(examId, perQuestion) {
      for (const item of perQuestion) {
        const question = state.questions.find(row => row.exam_id === examId && row.id === item.question_id);
        if (question) Object.assign(question, { worker_answer_index: item.answer_index, is_correct: item.is_correct });
      }
    },
    async deleteExams(examIds) {
      state.exams = state.exams.filter(exam => !examIds.includes(exam.id));
      state.questions = state.questions.filter(question => !examIds.includes(question.exam_id));
    },
    async getUsers(ids) { return users.filter(user => ids.includes(user.id)); },
    async listSkillNames(ids) { return skills.filter(skill => ids.includes(skill.id)).map(({ id, skill }) => ({ id, skill })); },
    async getSkills(ids) { return ids.map(id => skills.find(skill => skill.id === id)).filter(Boolean); },
    async upsertJobTitleSkills(jobTitle, skillIds) { state.jobTitleSkills.push({ jobTitle, skillIds }); },
    async getEnrollmentsForUser(userId) { return enrollments.filter(item => item.user_id === userId); },
    async getLearningGoal(userId) { return goals[userId] ?? null; },
    async getLearningContext(userId) {
      if (learningContexts[userId]) return learningContexts[userId];
      return goals[userId] ? { goal_summary: goals[userId], project_context: null, desired_outcome: null, updated_at: null } : null;
    },
    async getJobTitleSkillSource(jobTitle) {
      const normalized = (jobTitle || '').trim().toLowerCase();
      const found = [...state.jobTitleSkills].reverse().find(item => item.jobTitle === normalized);
      return found ? { source: 'manual', updated_at: null } : null;
    },
  };
  return repo;
}
