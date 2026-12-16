import { supabase } from '../config/supabase.js';
import { getCachedOrganizations, getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { deleteMembership } from './membershipService.js';
import { listProviderOrganizationIds } from './providerService.js';
import { invalidateAccountStatus } from './identityService.js';
import { purgeUserData } from './userPurgeService.js';
import { getAllMemberships, getAllPendingInvitations } from './workosDataService.js';
import { listAllWorkos } from '../utils/workosPages.js';
import { escapeLike } from '../utils/escapeLike.js';

/**
 * Puerto de ClarityAuth/actions/users.ts. Users son globales en WorkOS (no
 * pertenecen a una sola organización).
 */

/** Deriva el estado global de un usuario a partir de sus membresías. */
function deriveOverallStatus(memberships, hasPendingInvitation) {
  if (memberships.some((m) => m.status === 'active')) return 'active';
  if (memberships.some((m) => m.status === 'pending')) return 'pending';
  if (memberships.length > 0) return 'inactive';
  if (hasPendingInvitation) return 'pending';
  return 'inactive';
}

/**
 * Lista los usuarios de WorkOS junto con cuántas empresas tienen asociadas y
 * su estado general.
 *
 * `workos.userManagement.listUsers()` es global (no filtra por
 * organización), así que sin excluir nada acá los admins internos de
 * Clarity Learning aparecerían mezclados en este listado de usuarios de
 * empresas cliente, con 0 empresas y estado "Inactivo" sin sentido. Se
 * excluyen los admins que NO tengan ninguna membresía en una empresa
 * cliente — si además de admin son parte de una empresa (mismo correo en
 * ambos roles), sí deben verse acá reflejando esa membresía, solo que sin
 * contar su rol de admin como si fuera una empresa.
 */
export async function listUsers(req) {
  const workos = getWorkosClient();

  const [users, memberships, pendingInvitations, clarityMemberships] = await Promise.all([
    listAllWorkos((options) => workos.userManagement.listUsers(options)),
    getAllMemberships(req),
    getAllPendingInvitations(req),
    listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId: getClarityOrganizationId(), statuses: ['active'], ...options })),
  ]);

  const membershipsByUserId = new Map();
  for (const membership of memberships) {
    const list = membershipsByUserId.get(membership.userId);
    if (list) list.push(membership);
    else membershipsByUserId.set(membership.userId, [membership]);
  }

  const pendingEmails = new Set(pendingInvitations.map((invitation) => invitation.email));
  const adminUserIds = new Set(clarityMemberships.data.map((m) => m.userId));

  return users.data
    .map((user) => ({ user, userMemberships: membershipsByUserId.get(user.id) ?? [] }))
    .filter(({ user, userMemberships }) => !(adminUserIds.has(user.id) && userMemberships.length === 0))
    .map(({ user, userMemberships }) => {
      const hasPendingInvitation = userMemberships.length === 0 && pendingEmails.has(user.email);
      return {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        companyCount: userMemberships.length,
        companyIds: userMemberships.map((m) => m.organizationId),
        status: deriveOverallStatus(userMemberships, hasPendingInvitation),
        createdAt: user.createdAt,
      };
    });
}

export async function getUser(userId) {
  const workos = getWorkosClient();

  let user;
  try {
    user = await workos.userManagement.getUser(userId);
  } catch {
    return null;
  }

  const [memberships, organizations, pendingInvitations] = await Promise.all([
    // Sin `statuses`, WorkOS solo devuelve las membresías activas — una
    // empresa donde este usuario está suspendido desaparecería de su ficha.
    workos.userManagement.listOrganizationMemberships({ userId, statuses: ['active', 'inactive'], limit: 100 }),
    getCachedOrganizations(),
    supabase.from('user_invitations').select('workos_organization_id').ilike('email', escapeLike(user.email)).eq('status', 'pending'),
  ]);

  const orgNameById = new Map(organizations.map((org) => [org.id, org.name]));
  const memberOrgIds = new Set(memberships.data.map((m) => m.organizationId));

  const membershipRows = memberships.data.map((m) => ({
    organizationId: m.organizationId,
    organizationName: orgNameById.get(m.organizationId) ?? 'Empresa',
    status: m.status,
    membershipId: m.id,
    roleSlug: m.role?.slug ?? null,
  }));

  // Invitaciones pendientes a empresas donde el usuario todavía no tiene
  // membresía (invitado pero aún no aceptó).
  if (pendingInvitations.error) {
    console.error('No se pudieron leer las invitaciones pendientes del usuario:', pendingInvitations.error);
  }
  for (const invitation of pendingInvitations.data ?? []) {
    if (memberOrgIds.has(invitation.workos_organization_id)) continue;
    membershipRows.push({
      organizationId: invitation.workos_organization_id,
      organizationName: orgNameById.get(invitation.workos_organization_id) ?? 'Empresa',
      status: 'pending',
      membershipId: null,
      roleSlug: null,
    });
  }

  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    createdAt: user.createdAt,
    memberships: membershipRows,
  };
}

/**
 * Busca la fila del LMS de una persona de WorkOS: por el enlace explícito y,
 * si todavía no se vinculó (invitada que nunca entró), por correo — salvo que
 * esa fila ya pertenezca a otra cuenta de WorkOS.
 */
async function findLmsRow(workosUserId, email) {
  const linked = await supabase.from('users').select('id, email, workos_user_id').eq('workos_user_id', workosUserId).maybeSingle();
  if (linked.data) return linked.data;
  if (!email) return null;
  const byEmail = await supabase.from('users').select('id, email, workos_user_id').ilike('email', email.replace(/[\\%_]/g, '\\$&')).maybeSingle();
  if (byEmail.data?.workos_user_id && byEmail.data.workos_user_id !== workosUserId) return null;
  return byEmail.data ?? null;
}

/**
 * Borrado real y permanente de la cuenta — no solo "sacarlo de una
 * empresa". Borra TODO lo suyo: su fila en `public.users` y, por cascada en la
 * base, sus exámenes diagnósticos con resultados, inscripciones a cursos,
 * objetivos personales, tickets y borradores (lo que creó para otras personas
 * se conserva sin su nombre). También su nómina, invitaciones y
 * sus membresías (reutiliza `deleteMembership`, empresa
 * por empresa — no hay un endpoint de WorkOS para borrarlas todas de una) y
 * el User de WorkOS.
 *
 * Los datos propios se borran primero y sin ignorar errores: si algo falla,
 * la cuenta de WorkOS sigue intacta y se puede reintentar sin dejar a medias.
 *
 * No deja que nadie se borre a sí mismo — mismo criterio que ya usan
 * revokeAdminAccess/deleteAdminAccess para el equipo interno.
 */
export async function deleteUserAccount(userId, currentUserId) {
  if (userId === currentUserId) {
    return { ok: false, error: 'No puedes eliminar tu propia cuenta.' };
  }

  const workos = getWorkosClient();
  try {
    // El correo hace falta para hallar su fila del LMS y sus rastros en ClarityAuth.
    const workosUser = await workos.userManagement.getUser(userId).catch(() => null);
    const memberships = await workos.userManagement.listOrganizationMemberships({
      userId,
      statuses: ['active', 'inactive', 'pending'],
      limit: 100,
    });

    // El equipo interno y las corporaciones proveedoras se gestionan en sus
    // propios módulos, con sus guardas (último admin, titular del proveedor).
    // Borrar la cuenta desde acá las saltaría. Se comprueba ANTES de borrar nada: rechazar después
    // de purgar dejaba a esa persona sin sus datos aunque la respuesta fuera un error.
    // También cuenta el acceso de proveedor por tabla (provider_members), que no es una
    // membresía de WorkOS: sin esto, la fila quedaba huérfana y se saltaba la guarda del titular.
    // Si no se puede leer, no se borra (falla cerrado).
    const managedElsewhere = new Set([getClarityOrganizationId(), ...(await listProviderOrganizationIds())]);
    const { data: providerAccess, error: providerAccessError } = await supabase
      .from('provider_members')
      .select('id, users!inner(workos_user_id)')
      .eq('users.workos_user_id', userId)
      .limit(1);
    if (providerAccessError) throw providerAccessError;
    if ((providerAccess?.length ?? 0) > 0 || memberships.data.some((membership) => managedElsewhere.has(membership.organizationId))) {
      return {
        ok: false,
        error: 'Esta persona pertenece al equipo de Clarity o a un proveedor. Gestiona su acceso desde el módulo correspondiente.',
      };
    }

    const lmsRow = await findLmsRow(userId, workosUser?.email);
    await purgeUserData(supabase, { lmsUserId: lmsRow?.id ?? null, email: workosUser?.email ?? lmsRow?.email ?? null });

    for (const membership of memberships.data) {
      await deleteMembership(membership.id, membership.organizationId);
    }

    await workos.userManagement.deleteUser(userId);
    invalidateAccountStatus(userId);

    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al eliminar la cuenta del usuario:', error);
    return { ok: false, error: 'No pudimos eliminar la cuenta. Inténtalo nuevamente.' };
  }
}
