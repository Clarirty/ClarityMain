/**
 * Express 4 no atrapa los errores de handlers `async`: una promesa rechazada
 * queda sin manejar y puede tumbar el proceso. Este envoltorio los manda al
 * manejador central de errores.
 */
export const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
