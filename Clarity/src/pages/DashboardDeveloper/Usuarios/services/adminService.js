import { API_URL as API_HOST, apiFetch } from "@/lib/apiClient";
/**
 * Cliente de los endpoints de administración (`/api/admin/*`, Fase 3 de la
 * migración). Reemplaza al `userService.js` anterior, que hacía CRUD directo
 * sobre `public.users`/`public.companies` — el modelo nuevo es WorkOS
 * (Organizations, Users, Memberships, Invitations), orquestado por esos
 * endpoints.
 *
 * Todas las peticiones van con `credentials: "include"` (cookie de sesión
 * httpOnly, cross-origin) y devuelven la forma `{ ok, data }` /
 * `{ ok, error, fieldErrors }` — mismo contrato que `ActionResult` en
 * ClarityAuth (ver backend/utils/actionResult.js).
 */
const API_URL = "/admin";

async function request(path, options = {}) {
  const res = await apiFetch(`${API_URL}${path}`, {
    ...options,
  });

  // Los GET que listan/leen no usan el sobre {ok,data} — devuelven el
  // recurso directo (ver adminCompanyRoutes.js/adminUserRoutes.js).
  const isWrite = options.method && options.method !== "GET";
  const body = await res.json().catch(() => null);

  if (!isWrite) {
    if (!res.ok) throw new Error(body?.error || `Error HTTP ${res.status}`);
    return body;
  }

  if (!res.ok || !body?.ok) {
    const error = new Error(body?.error || `Error HTTP ${res.status}`);
    error.fieldErrors = body?.fieldErrors;
    throw error;
  }
  return body.data;
}

// ─── Empresas ────────────────────────────────────────────────────────────
export const listCompanies = () => request("/companies");
export const listCompanyOptions = () => request("/companies/options");
export const createCompany = (input) => request("/companies", { method: "POST", body: JSON.stringify(input) });
export const setAdminsTrain = (id, enabled) =>
  request(`/companies/${id}/admins-train`, { method: "PATCH", body: JSON.stringify({ enabled }) });

export const setCompanyStatus = (id, status) =>
  request(`/companies/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
export const deleteCompany = (id) => request(`/companies/${id}`, { method: "DELETE" });
export const getCompanyCourseCapacity = (id) => request(`/companies/${id}/course-capacity`);

// ─── Miembros e invitaciones de una empresa ────────────────────────────────
export const listCompanyMembers = (organizationId) => request(`/companies/${organizationId}/members`);
export const listCompanyInvitations = (organizationId) => request(`/companies/${organizationId}/invitations`);
export const inviteUser = (organizationId, input) =>
  request(`/companies/${organizationId}/invitations`, { method: "POST", body: JSON.stringify(input) });
export const revokeInvitation = (organizationId, invitationId) =>
  request(`/companies/${organizationId}/invitations/${invitationId}`, { method: "DELETE" });
export const previewEmployeeList = (organizationId, file) => {
  const formData = new FormData();
  formData.append("file", file);
  return request(`/companies/${organizationId}/employees/preview`, { method: "POST", body: formData });
};
export const uploadEmployeeList = (organizationId, file) => {
  const formData = new FormData();
  formData.append("file", file);
  return request(`/companies/${organizationId}/employees/upload`, { method: "POST", body: formData });
};

// ─── Catálogo de cargos (una empresa puntual) ──────────────────────────────
export const listCompanyPositions = (organizationId) => request(`/companies/${organizationId}/positions`);
export const createCompanyPosition = (organizationId, name) =>
  request(`/companies/${organizationId}/positions`, { method: "POST", body: JSON.stringify({ name }) });
export const deleteCompanyPosition = (organizationId, positionId) =>
  request(`/companies/${organizationId}/positions/${positionId}`, { method: "DELETE" });
export const uploadCompanyPositions = (organizationId, file) => {
  const formData = new FormData();
  formData.append("file", file);
  return request(`/companies/${organizationId}/positions/upload`, { method: "POST", body: formData });
};

// ─── Membresías (una empresa puntual) ──────────────────────────────────────
export const deactivateMembership = (organizationId, membershipId) =>
  request(`/companies/${organizationId}/members/${membershipId}/deactivate`, { method: "PATCH" });
export const reactivateMembership = (organizationId, membershipId) =>
  request(`/companies/${organizationId}/members/${membershipId}/reactivate`, { method: "PATCH" });
export const deleteMembership = (organizationId, membershipId) =>
  request(`/companies/${organizationId}/members/${membershipId}`, { method: "DELETE" });
export const updateMembershipRole = (organizationId, membershipId, roleSlug) =>
  request(`/companies/${organizationId}/members/${membershipId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ roleSlug }),
  });
export const updateEmployeeCargo = (organizationId, email, cargo) =>
  request(`/companies/${organizationId}/members/${encodeURIComponent(email)}/cargo`, {
    method: "PATCH",
    body: JSON.stringify({ cargo }),
  });

// ─── Usuarios ───────────────────────────────────────────────────────────
export const listUsers = () => request("/users");
export const getUser = (id) => request(`/users/${id}`);
export const deleteUserAccount = (id) => request(`/users/${id}`, { method: "DELETE" });

// ─── Equipo administrador (Organization interna) ───────────────────────────
export const listAdmins = () => request("/admins");
export const listAdminInvitations = () => request("/admins/invitations");
export const inviteAdmin = (input) => request("/admins/invitations", { method: "POST", body: JSON.stringify(input) });
export const revokeAdminInvitation = (invitationId) => request(`/admins/invitations/${invitationId}`, { method: "DELETE" });
export const revokeAdminAccess = (membershipId, targetUserId) =>
  request(`/admins/${membershipId}/deactivate`, { method: "PATCH", body: JSON.stringify({ targetUserId }) });
export const reactivateAdminAccess = (membershipId) => request(`/admins/${membershipId}/reactivate`, { method: "PATCH" });
export const deleteAdminAccess = (membershipId, targetUserId) =>
  request(`/admins/${membershipId}`, { method: "DELETE", body: JSON.stringify({ targetUserId }) });

// ─── Plantilla de Excel ────────────────────────────────────────────────────
export const employeeTemplateUrl = `${API_HOST}${API_URL}/employee-template`;

// ─── Proveedores de cursos (corporaciones que suben cursos) ────────────────
export const listProviders = () => request("/providers");
export const createProvider = (input) => request("/providers", { method: "POST", body: JSON.stringify(input) });
export const setProviderStatus = (id, status) =>
  request(`/providers/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
export const resendProviderInvitation = (id) => request(`/providers/${id}/resend-invitation`, { method: "POST" });
