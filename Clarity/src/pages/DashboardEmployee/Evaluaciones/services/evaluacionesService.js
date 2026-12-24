import { apiRequest } from '@/lib/apiRequest';

/**
 * Servicio de evaluaciones de la persona autenticada. Todo viene del servidor:
 * el examen pendiente llega sin respuestas correctas y la calificación la hace
 * el backend al enviarlo.
 */

const MINUTES_PER_QUESTION = 1.5;

// «1 dic 2026», sin «de» ni punto en el mes.
const shortDate = (value, options) => new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', ...options }).replace(/ de /g, ' ').replace('.', '');
const formatDate = value => shortDate(value, { year: 'numeric' });

/**
 * Lo que la persona tiene por responder. `state`: 'ready' (hay examen), 'preparing' (le corresponde pero aún se está preparando) o 'none'.
 * `exam.dueAt` es la fecha límite (null si la empresa no definió plazo).
 * @returns {Promise<{exam: {id: string, version: number, jobTitle: string, dueAt: string | null, questions: {id: string, question: string, options: string[]}[]} | null, state: 'ready' | 'preparing' | 'none', dueDays: number | null}>}
 */
export const getPending = async () => {
  const { exam = null, state = exam ? 'ready' : 'none', dueDays = null } = await apiRequest('/diagnostic/pending');
  return { exam, state, dueDays };
};

/**
 * @param {string} examId
 * @param {{question_id: string, answer_index: number}[]} answers
 * @returns {Promise<{correct: number, total: number, percentage: number, bySkill: {skill_name: string, correct: number, total: number}[]}>}
 */
export const submitExam = (examId, answers) => apiRequest(`/diagnostic/${examId}/submit`, { method: 'POST', body: { answers } });

/** Datos para la tarjeta del examen pendiente. */
export const toExamCard = exam => ({
  id: exam.id,
  title: `Examen diagnóstico: ${exam.jobTitle}`,
  description: 'Esta evaluación mide las competencias definidas para tu cargo con situaciones reales de trabajo. Responde con calma: no hay límite de tiempo y tus resultados guiarán tu plan de desarrollo.',
  competencies: [],
  durationMinutes: Math.max(5, Math.round(exam.questions.length * MINUTES_PER_QUESTION)),
  totalQuestions: exam.questions.length,
  status: 'available',
  nextScheduledDate: null,
  type: 'diagnostic',
  dueText: exam.dueAt ? `Antes del ${shortDate(exam.dueAt)}` : null,
});

/** @returns {Promise<{id: string, examTitle: string, date: string, globalScore: number, maxScore: number, competencyScores: {name: string, score: number}[], status: 'completed'}[]>} */
export const getEvaluationHistory = async () => {
  const { results } = await apiRequest('/diagnostic/results');
  return results.map(result => ({
    id: result.id,
    examTitle: `Examen diagnóstico, versión ${result.version}`,
    date: formatDate(result.completedAt),
    globalScore: result.percentage,
    maxScore: 100,
    competencyScores: result.bySkill.map(skill => ({ name: skill.skill_name, score: skill.total ? Math.round((skill.correct / skill.total) * 100) : 0 })),
    status: 'completed',
  }));
};
