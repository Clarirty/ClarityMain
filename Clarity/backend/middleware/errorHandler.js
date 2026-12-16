const CLIENT_ERROR_MESSAGES = {
  400: 'La solicitud no es válida.',
  413: 'La solicitud es demasiado grande.',
};

function statusOf(error) {
  if (error?.name === 'MulterError') return error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  const status = error?.status ?? error?.statusCode;
  return Number.isInteger(status) && status >= 400 && status < 500 ? status : 500;
}

/**
 * Último manejador de errores de Express. Registra el error completo en el
 * servidor y responde con un mensaje genérico: el texto original puede traer
 * nombres de tablas, rutas o consultas.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = statusOf(err);

  // Un error del cliente (cuerpo demasiado grande, JSON mal formado) no es un fallo del servidor:
  // una línea basta. La traza completa se reserva para los errores internos.
  if (status < 500) {
    console.warn(`[BACKEND] ${req.method} ${req.url} rechazada (${status}): ${err.message}`);
  } else {
    console.error(`[BACKEND ERROR GLOBAL] en ${req.method} ${req.url}:`, err.stack || err.message);
  }
  const message = status === 500 ? 'Error interno del servidor' : CLIENT_ERROR_MESSAGES[status] ?? 'No pudimos procesar la solicitud.';
  res.status(status).json({ error: message });
}
