import { supabase } from '../config/supabase.js';
import { getWorkosClient } from '../config/workos.js';
import { invalidateProviderMembership } from '../middleware/requireProvider.js';
import { invalidateProviderPeople } from './accountConflictService.js';
import { revokeInvitation } from './invitationService.js';
import { addProviderMember } from './providerAdminService.js';
import { ProviderCourseError } from './providerCourseService.js';
import { PROVIDER_ROLE_SLUGS, invalidateProviderAccess } from './providerService.js';
import { listAllWorkos } from '../utils/workosPages.js';

/**
 * Equipo de una corporación proveedora — lo gestiona SOLO su jefe (`owner`),
 * la ruta ya lo exige. Todo se filtra por `scope.providerId`/organización del
 * propio proveedor (`scope` = `req.provider`), nunca por algo del cliente.
 *
 * Dos orígenes de miembro, igual que en el resto del módulo:
 *  - `membership`: membresía nativa en la organización del proveedor (rol provider_*).
 *  - `access`:     persona que ya tenía cuenta en otra organización, con acceso por
 *                  `provider_members` (sin segunda membresía en WorkOS).
 *
 * Los errores reutilizan `ProviderCourseError` (404/403/...), que la ruta ya
 * traduce a su código HTTP.
 */

const providers = () => supabase.from('providers');

async function getProvider(providerId) {
  const { data, error } = await providers().select('id, name, workos_organization_id').eq('id', providerId).maybeSingle();
  if (error || !data) throw new ProviderCourseError(404, 'No encontramos tu corporación.');
  return data;
}

const displayName = (user) => [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;

export async function listProviderTeam(scope) {
  const provider = await getProvider(scope.providerId);
  const workos = getWorkosClient();

  const [memberships, accessRows, invitations] = await Promise.all([
    listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId: provider.workos_organization_id, statuses: ['active', 'inactive'], ...options })),
    supabase.from('provider_members').select('id, role, users(workos_user_id)').eq('provider_id', provider.id),
    supabase
      .from('user_invitations')
      .select('id, email, name, role_slug, expires_at')
      .eq('workos_organization_id', provider.workos_organization_id)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString()),
  ]);
  if (accessRows.error) throw accessRows.error;
  if (invitations.error) throw invitations.error;

  const entries = [
    ...memberships.data.map((m) => ({
      id: m.id,
      source: 'membership',
      userId: m.userId,
      role: PROVIDER_ROLE_SLUGS[m.role?.slug] ?? 'instructor',
      status: m.status,
    })),
    ...accessRows.data.map((row) => ({ id: row.id, source: 'access', userId: row.users?.workos_user_id, role: row.role, status: 'active' })),
  ];

  const members = await Promise.all(
    entries.map(async (entry) => {
      const user = await workos.userManagement.getUser(entry.userId);
      return {
        id: entry.id,
        source: entry.source,
        name: displayName(user),
        email: user.email,
        role: entry.role,
        status: entry.status,
        isSelf: entry.userId === scope.userId,
      };
    })
  );

  return {
    members,
    invitations: invitations.data.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: PROVIDER_ROLE_SLUGS[row.role_slug] ?? 'instructor',
      expiresAt: row.expires_at,
    })),
  };
}

/** Invita (o da acceso directo, si ya tiene cuenta) a un profesor. */
export async function inviteInstructor(scope, { name, email }, invitedById) {
  const provider = await getProvider(scope.providerId);
  const added = await addProviderMember({
    provider: { id: provider.id, organizationId: provider.workos_organization_id, name: provider.name },
    email,
    name,
    role: 'instructor',
    invitedById,
    external: true,
  });
  if (!added.ok) throw new ProviderCourseError(422, added.error);
  return { accessGranted: Boolean(added.accessGranted) };
}

/**
 * Quita a un profesor. El jefe solo puede quitar profesores (no a otro jefe
 * ni a sí mismo): quitar a un jefe lo hace el equipo de Clarity, así una
 * corporación nunca se queda sin nadie a cargo.
 */
export async function removeTeamMember(scope, source, id) {
  const provider = await getProvider(scope.providerId);

  if (source === 'access') {
    const { data, error } = await supabase
      .from('provider_members')
      .select('id, role, users(workos_user_id)')
      .eq('id', id)
      .eq('provider_id', provider.id)
      .maybeSingle();
    if (error || !data) throw new ProviderCourseError(404, 'No encontramos a esa persona.');
    const workosUserId = data.users?.workos_user_id;
    if (data.role === 'owner' || workosUserId === scope.userId) {
      throw new ProviderCourseError(403, 'No puedes quitar al jefe de la corporación.');
    }

    const { error: deleteError } = await supabase.from('provider_members').delete().eq('id', data.id);
    if (deleteError) throw deleteError;
    invalidateProviderAccess(workosUserId);
    return { removed: true };
  }

  if (source === 'membership') {
    const workos = getWorkosClient();
    let membership;
    try {
      membership = await workos.userManagement.getOrganizationMembership(id);
    } catch {
      throw new ProviderCourseError(404, 'No encontramos a esa persona.');
    }
    if (membership.organizationId !== provider.workos_organization_id) {
      throw new ProviderCourseError(404, 'No encontramos a esa persona.');
    }
    if (PROVIDER_ROLE_SLUGS[membership.role?.slug] === 'owner' || membership.userId === scope.userId) {
      throw new ProviderCourseError(403, 'No puedes quitar al jefe de la corporación.');
    }

    await workos.userManagement.deleteOrganizationMembership(id);
    invalidateProviderMembership();
    invalidateProviderPeople();
    return { removed: true };
  }

  throw new ProviderCourseError(400, 'Tipo de miembro inválido.');
}

/** Cancela una invitación pendiente de la propia corporación. */
export async function revokeTeamInvitation(scope, invitationId) {
  const provider = await getProvider(scope.providerId);
  const { data, error } = await supabase
    .from('user_invitations')
    .select('id')
    .eq('id', invitationId)
    .eq('workos_organization_id', provider.workos_organization_id)
    .eq('status', 'pending')
    .maybeSingle();
  if (error || !data) throw new ProviderCourseError(404, 'No encontramos esa invitación.');

  const result = await revokeInvitation(data.id, provider.workos_organization_id);
  if (!result.ok) throw new ProviderCourseError(500, result.error);
  return { revoked: true };
}
