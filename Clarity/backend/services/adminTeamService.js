import { getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { invitationErrorMessage, issueInvitation, listCompanyMembers, listCompanyInvitations } from './invitationService.js';
import { invalidateClarityTeamMembership } from './identityService.js';
import { deactivateMembership, deleteMembership, reactivateMembership } from './membershipService.js';

/**
 * Puerto de ClarityAuth/actions/admins.ts. Administradores = miembros de la
 * Organization interna de Clarity Learning (distinta de las empresas
 * cliente). `listCompanyMembers`/`listCompanyInvitations` ya son genéricas
 * (no asumen "empresa cliente"), así que esto son solo wrappers que fijan el
 * ID de esa organización especial.
 */
export function listAdmins() {
  return listCompanyMembers(getClarityOrganizationId());
}

export function listAdminInvitations() {
  return listCompanyInvitations(getClarityOrganizationId());
}

/**
 * Invita a alguien al equipo admin de Clarity Learning. A diferencia de
 * `inviteUser` (invitationService.js), no pide cédula/cargo ni guarda
 * `company_roster` — eso es información de empleados de empresas cliente,
 * no aplica a un admin interno. Tampoco resuelve el nombre de la
 * organización vía `getCachedOrganizations()`: esa lista excluye a
 * propósito la Organization interna, así que el correo usa un nombre fijo.
 *
 * @param {{ name: string, email: string }} input ya validado con `inviteAdminSchema`
 * @param {{ email: string }} adminUser quien invita
 */
export async function inviteAdmin(input, adminUser) {
  const { name, email } = input;
  const clarityOrgId = getClarityOrganizationId();

  const existingAdmins = await listCompanyMembers(clarityOrgId);
  if (existingAdmins.some((admin) => admin.email.toLowerCase() === email && admin.status === 'active')) {
    return { ok: false, error: 'Esta persona ya es administrador activo.' };
  }

  const issued = await issueInvitation({
    organizationId: clarityOrgId,
    email,
    name,
    companyName: 'el equipo de Clarity Learning',
    invitedById: adminUser?.id,
  });
  if (!issued.ok) {
    return {
      ok: false,
      error: issued.reason === 'duplicate' ? 'Ya hay una invitación pendiente para ese correo.' : invitationErrorMessage(issued),
    };
  }

  return { ok: true, data: undefined };
}

/**
 * True si `membership` está actualmente activa y es la única membresía
 * activa de la Organization interna (revocarla/eliminarla dejaría el panel
 * sin ningún admin). Se consulta el estado puntual de la membresía en vez de
 * asumirlo, para no bloquear por error la eliminación de un admin que ya
 * estaba suspendido.
 */
async function isLastActiveAdmin(membership) {
  const workos = getWorkosClient();
  if (membership.status !== 'active') return false;

  const activeMemberships = await workos.userManagement.listOrganizationMemberships({
    organizationId: getClarityOrganizationId(),
    statuses: ['active'],
    limit: 100,
  });

  return activeMemberships.data.length <= 1;
}

/**
 * Revoca el acceso de un admin, con dos protecciones contra quedar
 * bloqueados fuera del panel: nadie puede revocarse a sí mismo, y no se
 * puede revocar al último admin activo. El chequeo de "uno mismo" se hace
 * contra la sesión real (`currentUserId`, resuelta en el servidor por
 * `requireAdmin`), no un flag del cliente.
 */
const NOT_FOUND = { ok: false, status: 404, error: 'No encontramos a esa persona en el equipo de Clarity.' };

/** La membresía del equipo interno; null si no existe o es de otra organización (una empresa o un proveedor). */
async function findTeamMembership(membershipId) {
  try {
    const membership = await getWorkosClient().userManagement.getOrganizationMembership(membershipId);
    return membership.organizationId === getClarityOrganizationId() ? membership : null;
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}

/**
 * Quién es la persona afectada sale de la propia membresía, nunca del cuerpo de la petición: si la protección
 * de "no a uno mismo" comparara un dato que manda el navegador, bastaría con mandar el de otra persona.
 */
async function guardedTeamChange(membershipId, currentUserId, verb, change) {
  const membership = await findTeamMembership(membershipId);
  if (!membership) return NOT_FOUND;
  if (membership.userId === currentUserId) return { ok: false, error: `No puedes ${verb} tu propio acceso de administrador.` };
  if (await isLastActiveAdmin(membership)) return { ok: false, error: `No puedes ${verb} al último administrador activo. Debe quedar al menos uno.` };
  const result = await change(membershipId, getClarityOrganizationId());
  invalidateClarityTeamMembership(); // el cambio tiene que verse ya, no a los 30 s de la caché
  return result;
}

/**
 * Revoca el acceso de un admin, con dos protecciones contra quedar bloqueados fuera del panel: nadie puede
 * revocarse a sí mismo (contra la sesión real, resuelta en el servidor por `requireAdmin`), y no se puede
 * revocar al último admin activo.
 */
export const revokeAdminAccess = (membershipId, currentUserId) => guardedTeamChange(membershipId, currentUserId, 'revocar', deactivateMembership);

export async function reactivateAdminAccess(membershipId) {
  const result = await reactivateMembership(membershipId, getClarityOrganizationId());
  invalidateClarityTeamMembership();
  return result;
}

/** Elimina por completo el acceso de un admin (a diferencia de revocar, no queda una fila "Suspendido"). Mismas protecciones. */
export const deleteAdminAccess = (membershipId, currentUserId) => guardedTeamChange(membershipId, currentUserId, 'eliminar', deleteMembership);
