/**
 * Cliente único de la API. Toda llamada al backend pasa por aquí: una sola
 * URL base, la cookie de sesión siempre incluida y un aviso global cuando la
 * sesión deja de valer. Antes cada servicio definía su propia URL (con
 * puertos de respaldo distintos) y manejaba por su cuenta los errores.
 */
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

// Códigos con los que `requireAuth` bloquea una cuenta (ver backend/middleware/requireAuth.js).
const BLOCKED_ACCOUNT_CODES = ["suspended", "company_inactive"];

export class ApiError extends Error {
  constructor(message, { status = 0, code, fieldErrors, data } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.data = data;
    // Alias de `data`: así lo leen las pantallas que muestran detalles del servidor.
    this.details = data;
  }
}

let sessionListener = null;

/**
 * Registra quién debe enterarse cuando la API dice que la sesión ya no vale:
 * `{ status: 401 }` (sin sesión o vencida) o `{ status: 403, code }` (cuenta
 * suspendida o empresa inactiva). Devuelve la función para darse de baja.
 * Un 403 de permisos normal no cuenta: la persona sigue con su sesión.
 */
export function onSessionProblem(listener) {
  sessionListener = listener;
  return () => {
    if (sessionListener === listener) sessionListener = null;
  };
}

async function reportSessionProblem(response) {
  if (!sessionListener) return;

  if (response.status === 401) {
    sessionListener({ status: 401 });
    return;
  }
  if (response.status === 403) {
    // Se lee una copia: el cuerpo original queda intacto para quien llamó.
    const body = await response.clone().json().catch(() => null);
    if (BLOCKED_ACCOUNT_CODES.includes(body?.code)) sessionListener({ status: 403, code: body.code });
  }
}

/**
 * `fetch` hacia la API: `path` va relativo a la URL base. Devuelve la respuesta
 * tal cual (el llamador decide cómo leerla), con la cookie de sesión incluida y
 * `Content-Type: application/json` cuando el cuerpo es texto.
 */
export async function apiFetch(path, init = {}) {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "include" });
  await reportSessionProblem(response);
  return response;
}

const MAX_BODY_BYTES = 10_000_000;

const isPlainBody = (body) => body !== null && typeof body === "object" && !(body instanceof FormData) && !(body instanceof Blob) && !(body instanceof URLSearchParams);

/**
 * Como `apiFetch`, pero devuelve el JSON y lanza `ApiError` si la respuesta no es correcta.
 * Un `body` que sea un objeto se envía como JSON; uno de más de 10 MB se rechaza antes de enviarlo.
 */
export async function apiRequest(path, { body, ...init } = {}) {
  const payload = isPlainBody(body) ? JSON.stringify(body) : body;
  if (typeof payload === "string" && new Blob([payload]).size > MAX_BODY_BYTES) {
    throw new ApiError("El contenido supera los 10 MB. Reduce el tamaño de las imágenes antes de guardar.", { status: 0, code: "REQUEST_TOO_LARGE" });
  }

  let response;
  try {
    response = await apiFetch(path, { ...init, ...(payload === undefined ? {} : { body: payload }) });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.", { status: 0 });
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error || `Error HTTP ${response.status}`, {
      status: response.status,
      code: data?.code,
      fieldErrors: data?.fieldErrors,
      data,
    });
  }
  return data;
}
