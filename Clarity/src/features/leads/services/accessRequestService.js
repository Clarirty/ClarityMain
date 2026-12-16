import { apiRequest } from "@/lib/apiRequest";

/**
 * Envía una solicitud de acceso de la landing (empresa interesada en Clarity) a la ruta pública
 * `POST /api/access-requests`. Si el servidor rechaza un dato, `ApiError.fieldErrors` dice cuál.
 */
export const submitAccessRequest = (data) => apiRequest("/access-requests", { method: "POST", body: data });
