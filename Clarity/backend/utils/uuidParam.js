import { denyUnlessClarityAdmin } from './routeGuards.js';
import { uuidSchema } from '../validations/ids.js';

/**
 * Un id de la URL que no es uuid nunca existe: responde 404 con un mensaje claro en vez de mandarlo a la
 * base de datos (donde terminaba en un 500 o, con un byte nulo, en un error de Postgres).
 */
export function uuidParams(router, names, message = 'No encontramos lo que buscas.') {
  for (const name of names) {
    router.param(name, (req, res, next, value) => {
      if (uuidSchema.safeParse(value).success) return next();
      if (denyUnlessClarityAdmin(req, res)) return undefined; // un `member` recibe 403, no 404, en acciones solo-admin
      return res.status(404).json({ error: message, code: 'NOT_FOUND' });
    });
  }
}
