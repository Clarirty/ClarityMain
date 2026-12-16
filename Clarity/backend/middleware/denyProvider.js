import { resolveLmsIdentity } from '../services/identityService.js';

/**
 * Se pone DESPUÉS de `requireAuth` en las rutas que solo exigen "estar
 * logueado" (tickets, listados de usuarios/empresas): un proveedor externo
 * está logueado, pero esos datos son de las empresas clientes y de Clarity.
 * Los proveedores solo usan `/api/provider/*` y `/api/auth/*`.
 */
export async function denyProvider(req, res, next) {
  try {
    const identity = req.identity !== undefined ? req.identity : await resolveLmsIdentity(req.auth);
    if (identity?.role === 'Provider') {
      return res.status(403).json({ error: 'No autorizado' });
    }
    next();
  } catch (error) {
    console.error('[auth] Error al verificar el rol:', error);
    res.status(503).json({ error: 'No se pudo verificar la autorización' });
  }
}
