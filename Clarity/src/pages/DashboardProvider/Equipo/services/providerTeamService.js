import { apiFetch } from "@/lib/apiClient";
/**
 * Cliente de `/api/provider/team`: el jefe de la corporación gestiona a sus
 * profesores. Mismo criterio de errores que el resto de servicios: lanza un
 * `Error` con el mensaje del servidor (y `fieldErrors` si hay validación).
 */
const API_URL = "/provider/team";

async function request(path = "", options = {}) {
  const res = await apiFetch(`${API_URL}${path}`, {
    ...options,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(body?.error || `Error HTTP ${res.status}`);
    error.fieldErrors = body?.fieldErrors;
    throw error;
  }
  return body;
}

/** @returns {Promise<{ members: Array, invitations: Array }>} */
export const listTeam = () => request();

/** Invita a un profesor (o le da acceso directo si ya tiene cuenta). Devuelve `{ accessGranted }`. */
export const inviteInstructor = ({ name, email }) => request("/invitations", { method: "POST", body: JSON.stringify({ name, email }) });

export const revokeInvitation = (id) => request(`/invitations/${id}`, { method: "DELETE" });

/** @param {"membership"|"access"} source */
export const removeMember = (source, id) => request(`/members/${source}/${id}`, { method: "DELETE" });
