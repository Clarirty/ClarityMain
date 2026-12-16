import { apiRequest } from '@/lib/apiRequest';
import { apiFetch, ApiError } from '@/lib/apiClient';
export { downloadPdf } from '@/features/laboratory/downloadPdf';

/**
 * Llamadas del Laboratorio. Los errores del servidor llegan como Error con
 * `code`, `status` y `details` (por ejemplo `details.toDelete` o `details.failedSkills`).
 */
export const listUsers = () => apiRequest('/users');
export const listCompanies = () => apiRequest('/users/companies');
export const listTaxonomy = () => apiRequest('/taxonomy');
export const resolveSkills = jobTitle => apiRequest('/laboratory/resolve-skills', { method: 'POST', body: { jobTitle } });

export const generateExam = ({ userId, jobTitle, skillIds }) => apiRequest('/laboratory/generate-exam', { method: 'POST', body: { userId, jobTitle, skillIds } });
export const regenerateSkill = ({ userId, jobTitle, skillId }) => apiRequest('/laboratory/regenerate-skill', { method: 'POST', body: { userId, jobTitle, skillId } });
export const saveExam = payload => apiRequest('/laboratory/save-exam', { method: 'POST', body: payload });

export const listExams = () => apiRequest('/laboratory/exams');
export const getExamDetail = examId => apiRequest(`/laboratory/exams/${examId}`);
export const getExamReport = async examId => {
  const response = await apiFetch(`/laboratory/exams/${examId}/report`);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.error || 'No pudimos descargar el informe.', { status: response.status, code: data?.code, data });
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] || `examen-diagnostico-${examId}.pdf`;
  return { filename, blob: await response.blob() };
};
export const getTargetContext = userId => apiRequest(`/laboratory/targets/${userId}/context`);
export const deleteExamVersion = examId => apiRequest(`/laboratory/exams/${examId}`, { method: 'DELETE' });
