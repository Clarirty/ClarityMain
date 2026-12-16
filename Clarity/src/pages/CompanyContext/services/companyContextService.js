import { apiFetch } from "@/lib/apiClient";
/**
 * Cliente de la información de la empresa.
 * - `/api/company-context`: el responsable de la empresa lee y edita la suya.
 * - `/api/admin/companies/:id/context`: el equipo de Clarity (Developer).
 * Ambos usan el sobre `{ ok, data }` / `{ ok, error, fieldErrors }`.
 */
async function request(url, options = {}) {
  const res = await apiFetch(url, {
    ...options,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    const error = new Error(body?.error || `Error HTTP ${res.status}`);
    error.fieldErrors = body?.fieldErrors;
    error.status = res.status;
    throw error;
  }
  return body.data;
}

export const getMyCompanyContext = () => request("/company-context");

export const saveMyCompanyContext = (payload) =>
  request("/company-context", { method: "PUT", body: JSON.stringify(payload) });

export const rewriteAnswer = (questionKey, text) =>
  request("/company-context/rewrite", { method: "POST", body: JSON.stringify({ questionKey, text }) });

export const getCompanyContextAsDeveloper = (organizationId) =>
  request(`/admin/companies/${organizationId}/context`);

export const saveCompanyContextAsDeveloper = (organizationId, payload) =>
  request(`/admin/companies/${organizationId}/context`, { method: "PUT", body: JSON.stringify(payload) });

/** Datos que la empresa confirma a mano: `{ industry?, location? }`; un valor vacío borra el dato. */
export const saveCompanyDetails = (details) =>
  request("/company-context/details", { method: "PATCH", body: JSON.stringify(details) });

/** Lista completa de ciudades de Colombia (para el buscador de ubicación). */
export const listCities = () => request("/company-context/cities");
