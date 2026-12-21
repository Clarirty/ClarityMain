import { supabase } from '../config/supabase.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_PATH_LENGTH = 300;

/**
 * Deja constancia de cada escritura en `request_log`: quién, qué ruta, con qué resultado
 * y desde qué IP. No guarda el cuerpo ni la consulta (pueden traer datos personales o tokens).
 * Es de mejor esfuerzo: si falla, solo se avisa y la petición sigue.
 * Va antes de las rutas: el actor se lee al terminar la respuesta, cuando ya pasó por la autenticación.
 */
export function auditTrail(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();
  // Algunas rutas lo montan antes de exigir sesión para que un intento sin sesión también quede registrado: no se repite.
  if (req.auditTrailAttached) return next();
  req.auditTrailAttached = true;

  res.on('finish', () => {
    const path = req.originalUrl.split('?')[0].slice(0, MAX_PATH_LENGTH);
    Promise.resolve(
      supabase
        .from('request_log')
        .insert({
          user_id: req.identity?.id ?? null,
          company_id: req.identity?.company_id ?? null,
          method: req.method,
          path,
          status: res.statusCode,
          ip: req.ip ?? null,
        })
    )
      .then(({ error }) => {
        if (error) console.error('[audit] No se pudo registrar la acción:', error.message ?? error);
      })
      .catch((error) => console.error('[audit] No se pudo registrar la acción:', error?.message ?? error));
  });
  next();
}
