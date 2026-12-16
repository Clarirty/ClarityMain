import { apiRequest } from '@/lib/apiRequest';

/**
 * Evolución real de la persona entre sus exámenes diagnósticos, calculada en
 * servidor: puntuación por examen, cada competencia con su valor anterior y
 * actual, y los indicadores que comparan "antes" y "ahora".
 *
 * @typedef {Object} Competency
 * @property {string} skill_id
 * @property {string} name
 * @property {number|null} current        - % en el examen más reciente
 * @property {number|null} previous       - % la última vez que se evaluó antes
 * @property {number|null} first          - % la primera vez que se evaluó
 * @property {number|null} change         - puntos vs. el valor anterior
 * @property {'up'|'down'|'same'|null} trend
 *
 * @typedef {Object} Performance
 * @property {boolean} hasData
 * @property {Array<{id: string, version: number, date: string, overall: number|null, skills: Object<string, number|null>}>} history
 * @property {Competency[]} competencies
 * @property {Object|null} kpis
 * @property {{completed: number, inProgress: number}} courses
 */

/** @returns {Promise<Performance>} */
export const getPerformance = signal => apiRequest('/learning-insights/performance', { signal });
