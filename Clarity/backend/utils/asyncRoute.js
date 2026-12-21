import express from 'express';

/**
 * Express 4 no atrapa los errores de handlers `async`: una promesa rechazada
 * queda sin manejar y puede tumbar el proceso. Este envoltorio los manda al
 * manejador central de errores.
 */
export const asyncRoute = (handler) => {
  const wrapped = (req, res, next) => { Promise.resolve(handler(req, res, next)).catch(next); };
  wrapped.wrapped = handler; // para que una guarda pueda reconocer el middleware original (ver routeGuards.js)
  return wrapped;
};

const METHODS = ['all', 'get', 'post', 'put', 'patch', 'delete'];

// Los manejadores de error de Express (4 parámetros) se dejan tal cual; el resto se envuelve.
const guard = (arg) => {
  if (Array.isArray(arg)) return arg.map(guard);
  return typeof arg === 'function' && arg.length !== 4 ? asyncRoute(arg) : arg;
};

/**
 * `express.Router()` cuyos manejadores y middlewares pasan siempre por
 * `asyncRoute`. Así una ruta `async` nueva no puede tumbar el proceso por olvidar el envoltorio.
 */
export function safeRouter(options) {
  const router = express.Router(options);
  for (const method of METHODS) {
    const original = router[method].bind(router);
    router[method] = (path, ...handlers) => original(path, ...handlers.map(guard));
  }
  return router;
}
