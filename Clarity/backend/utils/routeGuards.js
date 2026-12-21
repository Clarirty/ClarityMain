import { requireClarityAdmin } from '../middleware/requireAdmin.js';

const original = handler => handler?.wrapped ?? handler;

/**
 * ¿La ruta que se está resolviendo exige el rol `admin` del equipo de Clarity (lleva `requireClarityAdmin`)?
 * Los `router.param` corren ANTES que los middlewares de la ruta: sin esto, un `member` recibía 404 («ese id no
 * existe») donde le toca 403, y así averiguaba qué ids existen. Reconoce el middleware aunque `safeRouter` lo envuelva.
 */
export const routeNeedsClarityAdmin = req => Boolean(req.route?.stack?.some(layer => original(layer.handle) === requireClarityAdmin));

/** Responde 403 si la ruta exige `admin` y quien llama no lo es; si no, deja pasar (devuelve false). */
export function denyUnlessClarityAdmin(req, res) {
  if (!routeNeedsClarityAdmin(req) || req.auth?.clarityRole === 'admin') return false;
  requireClarityAdmin(req, res, () => {}); // responde el 403 con el mismo texto de siempre
  return true;
}
