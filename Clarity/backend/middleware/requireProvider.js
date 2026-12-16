import { getWorkosClient } from '../config/workos.js';
import { resolveProviderContext, resolveProviderTableAccess } from '../services/providerService.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { requireAuth } from './requireAuth.js';

/**
 * ¿Sigue activa la membresía de esta persona en la organización del
 * proveedor? Cacheado 60s (misma ventana que requireAdmin). Sin esto, a un
 * profesor al que le quitaron el acceso en WorkOS le seguiría funcionando el
 * token hasta que venza. Falla cerrado: ante un error devuelve `false`.
 */
const activeMembership = createTtlCache(async (key) => {
  const [userId, organizationId] = key.split('|');
  try {
    const memberships = await getWorkosClient().userManagement.listOrganizationMemberships({
      userId,
      organizationId,
      statuses: ['active'],
    });
    return memberships.data.length > 0;
  } catch (error) {
    console.error('[provider] No se pudo verificar la membresía:', error.message);
    return false;
  }
}, 60_000);

export function invalidateProviderMembership() {
  activeMembership.invalidateAll();
}

/**
 * Exige sesión válida de un proveedor: rol `provider_*` en el token, la
 * organización registrada y activa en `clarity_auth.providers`, y membresía
 * vigente. Deja en `req.provider` el alcance de esta persona:
 * `{ providerId, providerRole: 'owner' | 'instructor', userId }`.
 *
 * Todo filtro de datos del módulo se hace con `req.provider`, nunca con algo
 * que venga del body o de la URL.
 */
export function requireProvider(req, res, next) {
  requireAuth(req, res, async () => {
    try {
      // Dos orígenes: rol `provider_*` nativo (membresía en la organización del
      // proveedor) o acceso por tabla (persona que ya es de otra organización).
      const nativeContext = await resolveProviderContext(req.auth);
      const context = nativeContext ?? (await resolveProviderTableAccess(req.auth));
      if (!context || context.providerStatus !== 'active') {
        return res.status(403).json({ error: 'No autorizado' });
      }

      // La membresía vigente solo aplica al acceso nativo; el de tabla se corta
      // al quitar la fila, y la cuenta suspendida ya la frena `requireAuth`.
      if (nativeContext) {
        const stillMember = await activeMembership.get(`${req.auth.userId}|${context.organizationId}`);
        if (!stillMember) {
          return res.status(403).json({ error: 'No autorizado' });
        }
      }

      // Los cursos del proveedor se firman con la fila de la persona en `users` (requireAuth la deja en req.identity).
      if (!req.identity?.id) {
        return res.status(503).json({ error: 'No pudimos vincular tu cuenta de Clarity. Reintenta o contacta al equipo.' });
      }

      req.provider = {
        providerId: context.providerId,
        providerRole: context.providerRole,
        organizationId: context.organizationId,
        userId: req.auth.userId,
        lmsUserId: req.identity.id,
      };
      next();
    } catch (error) {
      console.error('[provider] Error al verificar el acceso del proveedor:', error);
      res.status(503).json({ error: 'No se pudo verificar la autorización' });
    }
  });
}
