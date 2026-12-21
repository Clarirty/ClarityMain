// Misma regla que `sanitizeReturnTo` del backend (backend/middleware/oauthState.js): solo rutas de esta app.
const RETURN_TO_PATTERN = /^\/(?!\/)[\w\-./?=&%]{0,199}$/;

/**
 * Un `returnTo` de la URL solo vale si es una ruta de esta misma app. Sin esto, `/login?returnTo=//sitio-malo.com`
 * sacaba del sitio a quien ya tenía sesión.
 */
export function safeReturnTo(value) {
  return typeof value === "string" && RETURN_TO_PATTERN.test(value) ? value : null;
}
