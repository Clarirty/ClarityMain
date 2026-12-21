import { supabase } from '../config/supabase.js';
import { getWorkosClient } from '../config/workos.js';
import { invalidateAdminMembership } from '../middleware/requireAdmin.js';
import { invalidateAccountStatus } from './identityService.js';
import { invalidateCompanyMembers } from './invitationService.js';

/**
 * Puerto de ClarityAuth/actions/memberships.ts. Las tres funciones reciben
 * `organizationId` (que allá no necesitaban, por el cache-tag global de
 * Next.js) para poder invalidar la caché de miembros de esa empresa acá.
 */

const MEMBERSHIP_NOT_FOUND = { ok: false, status: 404, error: 'No encontramos a esa persona en esta empresa.' };

/**
 * La membresía tiene que pertenecer a la empresa de la URL. WorkOS identifica
 * las membresías con un id global: sin esta comprobación, el id de una
 * membresía del equipo interno o de un proveedor se podía operar pasando
 * por cualquier empresa. Devuelve null si no existe o es de otra organización.
 */
async function findMembershipIn(membershipId, organizationId) {
  try {
    const membership = await getWorkosClient().userManagement.getOrganizationMembership(membershipId);
    return membership.organizationId === organizationId ? membership : null;
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}

/** Suspende el acceso de un usuario a una empresa. No elimina la membresía. */
export async function deactivateMembership(membershipId, organizationId) {
  const workos = getWorkosClient();
  try {
    if (!(await findMembershipIn(membershipId, organizationId))) return MEMBERSHIP_NOT_FOUND;
    await workos.userManagement.deactivateOrganizationMembership(membershipId);
    invalidateCompanyMembers(organizationId);
    invalidateAccountStatus();
    invalidateAdminMembership(); // quitar o cambiar el rol de alguien del equipo debe notarse ya, no en un minuto
    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al suspender la membresía:', error);
    return { ok: false, error: 'No pudimos suspender el acceso. Inténtalo nuevamente.' };
  }
}

export async function reactivateMembership(membershipId, organizationId) {
  const workos = getWorkosClient();
  try {
    if (!(await findMembershipIn(membershipId, organizationId))) return MEMBERSHIP_NOT_FOUND;
    await workos.userManagement.reactivateOrganizationMembership(membershipId);
    invalidateCompanyMembers(organizationId);
    invalidateAccountStatus();
    invalidateAdminMembership(); // quitar o cambiar el rol de alguien del equipo debe notarse ya, no en un minuto
    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al reactivar la membresía:', error);
    return { ok: false, error: 'No pudimos reactivar el acceso. Inténtalo nuevamente.' };
  }
}

const VALID_ROLE_SLUGS = ['member', 'admin'];

/**
 * Cambia el rol de una persona dentro de una empresa (Usuario ↔ Admin). Es el
 * `role.slug` de la Organization Membership en WorkOS lo que
 * `identityService.resolveLmsIdentity` lee como `auth.workosRole === 'admin'`
 * para decidir el rol — no había, hasta ahora, ninguna forma de tocarlo
 * desde la app: `inviteUser`/`acceptInvitation` crean la membresía sin
 * `roleSlug`, así que todo el mundo entraba como `member` (Usuario) sin
 * excepción, sin importar lo que dijera `public.users.role`.
 */
export async function updateMembershipRole(membershipId, organizationId, roleSlug) {
  if (!VALID_ROLE_SLUGS.includes(roleSlug)) {
    return { ok: false, error: 'Rol inválido.' };
  }

  const workos = getWorkosClient();
  try {
    if (!(await findMembershipIn(membershipId, organizationId))) return MEMBERSHIP_NOT_FOUND;
    const membership = await workos.userManagement.updateOrganizationMembership(membershipId, { roleSlug });
    // WorkOS manda; esto solo mantiene al día la copia de public.users.role. Se
    // limita a Admin/Usuario para no pisar nunca a un Developer.
    await supabase
      .from('users')
      .update({ role: roleSlug === 'admin' ? 'Admin' : 'Usuario' })
      .eq('workos_user_id', membership.userId)
      .in('role', ['Admin', 'Usuario']);
    invalidateCompanyMembers(organizationId);
    invalidateAccountStatus();
    invalidateAdminMembership(); // quitar o cambiar el rol de alguien del equipo debe notarse ya, no en un minuto
    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al cambiar el rol de la membresía:', error);
    return { ok: false, error: 'No pudimos cambiar el rol. Inténtalo nuevamente.' };
  }
}

/**
 * Elimina la membresía por completo (a diferencia de suspender, no se puede
 * deshacer con "reactivar" — si la persona necesita acceso otra vez, hay que
 * volver a invitarla).
 *
 * Esto solo borra el vínculo con ESTA empresa en WorkOS — nunca el User de
 * WorkOS ni su fila en `public.users` (nombre, cargo, si ya completó el
 * onboarding), porque esa persona podría seguir teniendo acceso a otra
 * empresa o al equipo interno. Sin este chequeo, volver a invitarla
 * heredaba silenciosamente el nombre/cargo/onboarding de la vez anterior
 * en vez de arrancar de cero — el bug real detrás de "no me salió el
 * onboarding al re-invitarlo".
 */
export async function deleteMembership(membershipId, organizationId) {
  const workos = getWorkosClient();
  try {
    const membership = await findMembershipIn(membershipId, organizationId);
    if (!membership) return MEMBERSHIP_NOT_FOUND;
    await workos.userManagement.deleteOrganizationMembership(membershipId);
    invalidateCompanyMembers(organizationId);
    invalidateAccountStatus();
    invalidateAdminMembership(); // quitar o cambiar el rol de alguien del equipo debe notarse ya, no en un minuto

    const remaining = await workos.userManagement.listOrganizationMemberships({
      userId: membership.userId,
      statuses: ['active', 'inactive'],
    });
    if (remaining.data.length === 0) {
      // `full_name` también se resetea acá — si no, el paso de nombre en
      // /onboarding se pre-cargaba con el de la vez anterior en vez de
      // quedar vacío para que la persona lo tipee de cero. La columna es
      // `not null`, así que el respaldo es el correo (mismo criterio que
      // `linkLmsUser`/Onboarding.jsx usan en todos lados) — no un `null` a
      // secas, que la base rechaza.
      const { data: row } = await supabase.from('users').select('id, email').eq('workos_user_id', membership.userId).maybeSingle();
      if (row) {
        const { error } = await supabase
          .from('users')
          .update({
            onboarding_completed: false,
            position_status: 'pending',
            position_id: null,
            selected_position_id: null,
            // Sin ninguna membresía ya no pertenece a esa empresa: si no se suelta, al invitarla a otra seguiría
            // atada a la anterior (la empresa vieja la vería en su equipo y la cuenta quedaría bloqueada en la nueva).
            company_id: null,
            full_name: row.email,
          })
          .eq('id', row.id);
        if (error) console.error('No se pudo reiniciar el perfil tras eliminar la última membresía:', error);
      }
    }

    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al eliminar la membresía:', error);
    return { ok: false, error: 'No pudimos eliminar el acceso. Inténtalo nuevamente.' };
  }
}
