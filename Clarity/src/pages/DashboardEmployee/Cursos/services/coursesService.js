import { apiRequest } from '@/lib/apiRequest';
import { sanitizeCourse } from '@/lib/courseContent';

export const getLearningCatalog = signal => apiRequest('/learning/catalog', { signal });
export const getLearningTaxonomy = signal => apiRequest('/learning/taxonomy', { signal });
export const saveLearningContext = data => apiRequest('/learning/context', { method: 'PUT', body: data });
export const learningScope = learner => ({ expected_user_id: learner?.user_id, expected_company_id: learner?.company_id });
export const enrollInCourse = (id, learner) => apiRequest('/learning/enrollments', { method: 'POST', body: { course_id: id, ...learningScope(learner) } });
// El avance lo registra el servidor: aquí solo se le pide completar un bloque o calificar un quiz.
const blockPath = (id, blockId) => `/learning/enrollments/${id}/blocks/${encodeURIComponent(blockId)}`;
export const saveLearningPosition = (id, lastBlockId, learner) => apiRequest(`/learning/enrollments/${id}/progress`, { method: 'PATCH', body: { last_block_id: lastBlockId, ...learningScope(learner) } });
// `nextBlockId` (opcional): el módulo al que pasa la persona; el servidor lo recuerda en la misma llamada.
export const completeLearningBlock = (id, blockId, learner, nextBlockId) => apiRequest(`${blockPath(id, blockId)}/complete`, { method: 'POST', body: { ...(nextBlockId === undefined ? {} : { next_block_id: nextBlockId }), ...learningScope(learner) } });
export const submitLearningQuiz = (id, blockId, answers, learner) => apiRequest(`${blockPath(id, blockId)}/quiz`, { method: 'POST', body: { answers, ...learningScope(learner) } });
export const getLearningCourse = async id => sanitizeCourse(await apiRequest(`/learning/courses/${id}`));
