/** Error con código HTTP y código de negocio, que las rutas devuelven tal cual. */
export const diagnosticError = (status, code, message, extra = {}) => Object.assign(new Error(message), { status, code, ...extra });

/** Respuesta JSON de un error del módulo; los no previstos se registran y se ocultan. */
export function sendDiagnosticError(res, error, scope) {
  if (!error.status) {
    console.error(`[${scope}]`, error);
    return res.status(500).json({ error: 'No pudimos completar la operación. Intenta de nuevo.' });
  }
  const { status, code, message, toDelete, failedSkills, retryAfterSeconds } = error;
  return res.status(status).json({
    error: message, code,
    ...(toDelete ? { toDelete } : {}),
    ...(failedSkills ? { failedSkills } : {}),
    ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
  });
}
