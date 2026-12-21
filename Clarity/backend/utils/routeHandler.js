/**
 * Envoltorio común de los handlers de ruta. Cada archivo de rutas decide cómo se responde un error
 * (`onError(res, error, req)`); el resto es igual en todos: ejecutar la acción, esperar su resultado y
 * responderlo. Express 4 no atrapa los errores de funciones `async`, por eso todo pasa por aquí.
 *
 * La acción recibe `(req, res)` y puede:
 *  - devolver el valor a responder (se envía como JSON, con `status` si se indicó), o
 *  - responder ella misma con `res` (entonces no se vuelve a enviar nada), o
 *  - no devolver nada (la respuesta termina vacía).
 * Si fija el código antes (`res.status(201)`) y no se pasa `status`, ese código se conserva.
 */
export const routeHandler = (onError) => (action, status) => async (req, res) => {
  try {
    const result = await action(req, res);
    if (res.headersSent) return;
    if (status) res.status(status);
    // Una acción sin resultado que tampoco respondió termina vacía (no deja la petición colgada).
    if (result === undefined) { res.end(); return; }
    res.json(result);
  } catch (error) {
    if (res.headersSent) {
      console.error('[route] error después de responder:', error);
      return;
    }
    onError(res, error, req);
  }
};

/**
 * Respuesta de error para los servicios que lanzan errores con `status` (y a veces `code`): ese error se
 * muestra tal cual; cualquier otro es interno, se registra y se responde con un mensaje general.
 */
export function sendStatusError(res, error, { label, fallback }) {
  if (!error.status) console.error(`[${label}]`, error);
  // El código solo se envía si el error es propio: el de una base de datos (p. ej. 23503) es interno.
  return res.status(error.status || 500).json({ error: error.status ? error.message : fallback, ...(error.status ? { code: error.code } : {}) });
}
