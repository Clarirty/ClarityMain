import { resolveLmsIdentity } from '../services/identityService.js';
import { resolveSession } from './session.js';

const BLOCKED_STATUS_ERROR = {
  suspended: 'Tu acceso a esta cuenta fue suspendido. Contacta al administrador de tu empresa.',
  company_inactive: 'Tu empresa no tiene acceso activo en este momento. Contacta a Clarity.',
};

/**
 * Adjunta `req.auth` si hay una sesión válida, y sigue igual si no la hay.
 * Para endpoints que responden distinto según haya o no sesión (por ejemplo
 * `GET /api/auth/me`), no para proteger nada.
 */
export async function attachAuth(req, res, next) {
  try {
    req.auth = await resolveSession(req, res);
  } catch (error) {
    console.error('[auth] Error al resolver la sesión:', error);
    req.auth = null;
  }
  next();
}

/**
 * Exige sesión válida. Responde 401 sin cuerpo útil si no la hay — el
 * frontend distingue "no autenticado" de "sin permisos" por el código, no
 * por el mensaje.
 */
export async function requireAuth(req, res, next) {
  // Ya verificada antes en esta misma petición (ver app.js): no se repite la validación del token ni la consulta.
  if (req.authVerified) return next();
  try {
    req.auth = await resolveSession(req, res);
  } catch (error) {
    console.error('[auth] Error al resolver la sesión:', error);
    return res.status(401).json({ error: 'No autenticado' });
  }

  if (!req.auth) {
    return res.status(401).json({ error: 'No autenticado' });
  }

  // Sesión de WorkOS válida no significa acceso vigente: la empresa pudo
  // suspender a esta persona puntualmente o quedar inactiva ella misma (ver
  // resolveAccountStatus en identityService.js). Antes esto no se verificaba
  // acá, así que alguien suspendido seguía usando la API con normalidad
  // mientras su cookie de sesión siguiera viva.
  try {
    const identity = await resolveLmsIdentity(req.auth);
    req.identity = identity;
    if (identity && identity.accountStatus !== 'active') {
      return res.status(403).json({
        error: BLOCKED_STATUS_ERROR[identity.accountStatus] || 'No tienes acceso.',
        code: identity.accountStatus,
      });
    }
  } catch (error) {
    console.error('[auth] Error al verificar el estado de la cuenta:', error);
    return res.status(503).json({ error: 'No se pudo verificar el acceso.' });
  }

  req.authVerified = true;
  next();
}
