import { apiFetch, apiRequest } from "@/lib/apiClient";
import { sanitizeCourse } from "@/lib/courseContent";
/**
 * courseService.js
 * Capa de acceso a datos del módulo de cursos.
 * Toda comunicación con el backend pasa por aquí.
 *
 * `createCourseApi(baseUrl)` arma el cliente para una ruta base: el panel
 * Developer usa `/courses` (las funciones exportadas al final) y el panel de
 * proveedor usa `/provider/courses` con el mismo código.
 */

async function readError(response, fallback) {
  const errData = await response.json().catch(() => ({}));
  return new Error(errData.error || fallback);
}

const jsonRequest = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

export function createCourseApi(baseUrl) {
  return {
    /** Obtiene los cursos del catálogo (todos, o los del proveedor según la ruta). */
    getCourses: async (signal) => {
      const response = await apiFetch(baseUrl, { signal });
      if (!response.ok) throw await readError(response, "Error al obtener los cursos");
      const courses = await response.json();
      return Array.isArray(courses) ? courses.map(sanitizeCourse) : courses;
    },

    /** Un curso con todo su contenido (las listas solo traen cuántos bloques tiene). */
    getCourse: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}`);
      if (!response.ok) throw await readError(response, "No pudimos abrir el curso");
      return sanitizeCourse(await response.json());
    },

    /** Crea un nuevo curso. */
    createCourse: async (courseData) => {
      const response = await apiFetch(baseUrl, jsonRequest("POST", courseData));
      if (!response.ok) throw await readError(response, "Error al crear el curso");
      return response.json();
    },

    /** Actualiza un curso existente. */
    updateCourse: async (id, courseData) => {
      const response = await apiFetch(`${baseUrl}/${id}`, jsonRequest("PUT", courseData));
      if (!response.ok) throw await readError(response, "Error al actualizar el curso");
      return response.json();
    },

    /** Elimina un curso por ID. */
    deleteCourse: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}`, { method: "DELETE" });
      if (!response.ok) throw await readError(response, "Error al eliminar el curso");
      return response.json();
    },

    /** Aprueba (lo publica) o rechaza (con motivo) un curso de proveedor. Solo panel Developer. */
    reviewCourse: async (id, decision, notes) => {
      const response = await apiFetch(`${baseUrl}/${id}/review`, jsonRequest("PATCH", { decision, notes }));
      if (!response.ok) throw await readError(response, "Error al revisar el curso");
      return response.json();
    },

    /** Historial de revisión de un curso (quién, cuándo y con qué motivo). */
    getCourseReviews: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/reviews`);
      if (!response.ok) throw await readError(response, "No pudimos cargar el historial");
      return response.json();
    },

    /** Toma la revisión de un curso para que nadie más lo decida. Solo panel Developer. */
    claimReview: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/claim`, { method: "POST" });
      if (!response.ok) throw await readError(response, "No pudimos tomar la revisión");
      return response.json();
    },

    /** Suelta la revisión que habías tomado. Solo panel Developer. */
    releaseReview: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/release`, { method: "POST" });
      if (!response.ok) throw await readError(response, "No pudimos liberar la revisión");
      return response.json();
    },

    /** Retira de revisión un curso enviado. Solo panel de proveedor. */
    withdrawFromReview: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/withdraw`, { method: "POST" });
      if (!response.ok) throw await readError(response, "No pudimos retirar el curso de revisión");
      return response.json();
    },

    /** Crea una versión nueva (borrador) de un curso aprobado. Solo panel de proveedor. */
    createNewVersion: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/new-version`, { method: "POST" });
      if (!response.ok) throw await readError(response, "No pudimos crear la versión nueva");
      return response.json();
    },

    /** Envía un curso a revisión de Clarity. Solo panel de proveedor. */
    submitCourseForReview: async (id) => {
      const response = await apiFetch(`${baseUrl}/${id}/submit`, { method: "POST" });
      if (!response.ok) throw await readError(response, "Error al enviar el curso a revisión");
      return response.json();
    },

    /** Sube una imagen al bucket 'course-images' ({ courseId, type, fileData, fileName, mimeType }). */
    uploadCourseImage: async (uploadPayload) => {
      const response = await apiFetch(`${baseUrl}/upload-image`, jsonRequest("POST", uploadPayload));
      if (!response.ok) throw await readError(response, "Error al subir imagen al servidor de almacenamiento.");
      return response.json();
    },
  };
}

// Solo el panel Developer/Admin (`/courses`): el proveedor solo borra borradores, que nadie tiene asignados.
const developerApi = {
  ...createCourseApi("/courses"),

  /** Antes de confirmar un borrado: cuántas personas tienen el curso ({ status, enrollments, completed, inProgress }). */
  getDeletionImpact: async (id) => {
    const response = await apiFetch(`/courses/${id}/deletion-impact`);
    if (!response.ok) throw await readError(response, "No pudimos revisar quién tiene este curso");
    return response.json();
  },

  /** Cambia el estado de publicación (p. ej. archivar en lugar de borrar). */
  setCourseStatus: async (id, status) => {
    const response = await apiFetch(`/courses/${id}/status`, jsonRequest("PATCH", { status }));
    if (!response.ok) throw await readError(response, "No pudimos cambiar el estado del curso");
    return response.json();
  },
};

export const { getCourses, createCourse, updateCourse, deleteCourse, uploadCourseImage } = developerApi;
export { developerApi, sanitizeCourse };

// Gestión de cursos por empresa (cupos, audiencias, plazos, necesidades de contenido): solo panel Developer y Admin.
const request = (path = "", options) => apiRequest(`/courses${path}`, options);

export const getCourseContext = (signal) => request("/context", { signal });
export const searchCourseCompanies = (query, signal) => request(`/companies/search?q=${encodeURIComponent(query)}`, { signal });
export const lookupCourseCompanies = (ids, signal) => request(`/companies/lookup?ids=${encodeURIComponent(ids.join(","))}`, { signal });
export const getCourseTaxonomy = (signal) => request("/taxonomy", { signal });
export const saveCourseDuePolicy = (policy) => request("/due-policy", { method: "PUT", body: policy });
// Cómo llega un curso de Clarity o de un proveedor a la gente de la empresa del admin.
export const getCourseAccess = (id, signal) => request(`/${id}/access`, { signal });
export const saveCourseAccess = (id, access) => request(`/${id}/access`, { method: "PUT", body: access });
export const getContentNeeds = (signal) => request("/content-needs", { signal });
export const setCompanyCourseLimit = (id, limit) => request(`/companies/${id}/limit`, { method: "PUT", body: { limit } });
export const requestCourseQuota = (message, requestKey) => request("/quota-request", { method: "POST", body: { message, request_key: requestKey } });

// Carga masiva desde Markdown (solo Developer): `files` = [{ name, content }].
export const previewCourseImport = (files) => request("/import/preview", { method: "POST", body: { files } });
export const runCourseImport = (files) => request("/import", { method: "POST", body: { files } });
