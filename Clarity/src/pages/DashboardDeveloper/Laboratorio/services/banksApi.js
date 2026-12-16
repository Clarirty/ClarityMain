import { apiRequest } from '@/lib/apiRequest';

/** Bancos de preguntas por empresa y cargo (solo equipo de Clarity). Los errores llegan como ApiError con `code` y `status`. */
const base = '/laboratory/banks';

export const getOverview = companyId => apiRequest(`${base}/companies/${companyId}/overview`);
export const getQueue = companyId => apiRequest(`${base}/companies/${companyId}/queue`);
export const listEvents = (companyId, { action, limit } = {}) => {
  const query = new URLSearchParams({ ...(action ? { action } : {}), ...(limit ? { limit: String(limit) } : {}) }).toString();
  return apiRequest(`${base}/companies/${companyId}/events${query ? `?${query}` : ''}`);
};

/** Sin `positionKeys` se piden todos los cargos de la planta. */
export const generateBanks = (companyId, positionKeys) => apiRequest(`${base}/companies/${companyId}/generate`, { method: 'POST', body: positionKeys ? { positionKeys } : {} });
export const setAutoPublish = (companyId, { enabled, reason }) => apiRequest(`${base}/companies/${companyId}/auto-publish`, { method: 'PUT', body: { enabled, ...(reason ? { reason } : {}) } });

export const getBank = bankId => apiRequest(`${base}/${bankId}`);
export const retireBank = (bankId, reason) => apiRequest(`${base}/${bankId}/retire`, { method: 'POST', body: { reason } });
export const regenerateBank = (bankId, reason) => apiRequest(`${base}/${bankId}/regenerate`, { method: 'POST', body: reason ? { reason } : {} });
export const flagQuestion = (questionId, reason) => apiRequest(`${base}/questions/${questionId}/flag`, { method: 'POST', body: { reason } });

/** Competencias de un cargo: la IA las propone (o devuelve las ya aprobadas) y Developer las aprueba. Valen para todas las empresas. */
export const resolvePositionSkills = jobTitle => apiRequest('/laboratory/resolve-skills', { method: 'POST', body: { jobTitle } });
export const approvePositionSkills = (jobTitle, skillIds) => apiRequest('/laboratory/approve-skills', { method: 'POST', body: { jobTitle, skillIds } });
