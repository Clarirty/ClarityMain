/**
 * Error de negocio cuyo mensaje está pensado para mostrarse a la persona
 * (por ejemplo "La habilidad ya existe."). Cualquier otro error se considera
 * interno: se registra en el servidor y nunca se devuelve su texto.
 */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Error de negocio con `status` y `code` (el código estable lo usa el frontend para decidir qué mostrar).
 * Es el mismo que usan las rutas con `sendStatusError` (utils/routeHandler.js).
 */
export function statusError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

const isClientError = (error) => Number.isInteger(error?.status) && error.status >= 400 && error.status < 500;

/** Responde con el mensaje de un error de negocio, o con `fallbackMessage` si es interno. */
export function sendRouteError(res, error, fallbackMessage = 'No pudimos completar la operación.') {
  if (isClientError(error)) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: fallbackMessage });
}
