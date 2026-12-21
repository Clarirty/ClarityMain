import { supabase } from '../config/supabase.js';
import { getCachedOrganizations, getWorkosClient } from '../config/workos.js';
import { listAllWorkos } from '../utils/workosPages.js';

/**
 * Todas las membresías de todas las organizaciones (WorkOS exige filtrar por
 * organización o usuario — no hay un "listar todo" — así que esto pide una
 * página por organización, en paralelo).
 *
 * Deduplicado por request colgando la promesa de `req` (puerto de
 * `React.cache` de ClarityAuth): si en el mismo request se piden
 * `listUsers()` y `listCompanies()`, ambas comparten esta misma llamada en
 * vez de volver a pedirle lo mismo a WorkOS. No se cachea entre requests —
 * el estado de una membresía cambia con acciones de este panel y no
 * queremos mostrar un acceso revocado como activo.
 */
export function getAllMemberships(req) {
  if (!req._allMembershipsPromise) {
    req._allMembershipsPromise = (async () => {
      const workos = getWorkosClient();
      const organizations = await getCachedOrganizations();

      const pages = await Promise.all(
        organizations.map((org) =>
          // Sin `statuses`, WorkOS solo devuelve las membresías activas — las
          // suspendidas desaparecerían por completo de conteos y listados.
          listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId: org.id, statuses: ['active', 'inactive'], ...options }))
        )
      );

      return pages.flatMap((page) =>
        page.data.map((membership) => ({
          id: membership.id,
          userId: membership.userId,
          organizationId: membership.organizationId,
          status: membership.status,
          roleSlug: membership.role?.slug ?? null,
        }))
      );
    })();
  }
  return req._allMembershipsPromise;
}

/**
 * Invitaciones pendientes de todo el entorno. Vienen de `user_invitations` (no
 * de WorkOS) — son propias (ver routes/invitationRoutes.js), se mandan por
 * Resend en vez del correo automático de WorkOS. Deduplicada por request por
 * la misma razón que `getAllMemberships`.
 */
export function getAllPendingInvitations(req) {
  if (!req._allPendingInvitationsPromise) {
    req._allPendingInvitationsPromise = (async () => {
      const { data, error } = await supabase.from('user_invitations').select('email').eq('status', 'pending');

      if (error) {
        console.error('No se pudieron leer las invitaciones pendientes:', error);
        return [];
      }
      return data;
    })();
  }
  return req._allPendingInvitationsPromise;
}
