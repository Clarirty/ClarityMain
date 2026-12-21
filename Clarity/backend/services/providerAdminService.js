import { supabase } from '../config/supabase.js';
import { getWorkosClient, invalidateOrganizationsCache } from '../config/workos.js';
import { invalidateProviderPeople, resolveProviderMemberPath } from './accountConflictService.js';
import { expireStaleInvitations, issueInvitation } from './invitationService.js';
import { invalidateProviderAccess, invalidateProviderCache } from './providerService.js';
import { listAllWorkos } from '../utils/workosPages.js';

/**
 * Gestión de proveedores desde el panel Developer (equipo de Clarity).
 * Un proveedor = una Organization de WorkOS + una fila en `providers`. Su jefe entra con el rol `provider_admin`.
 */

const providers = () => supabase.from('providers');

export async function listProviders() {
  const { data, error } = await providers().select('*').order('created_at', { ascending: false });
  if (error) throw error;
  if (data.length === 0) return [];

  const workos = getWorkosClient();
  const [courseRows, memberPages] = await Promise.all([
    supabase.from('courses').select('provider_id').not('provider_id', 'is', null),
    Promise.all(
      data.map((provider) =>
        listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId: provider.workos_organization_id, statuses: ['active'], ...options }))
          .then((page) => page.data.length)
          // Un fallo de WorkOS en una organización no tiene que romper todo el listado.
          .catch(() => null)
      )
    ),
  ]);

  const coursesByProvider = new Map();
  for (const row of courseRows.data ?? []) {
    coursesByProvider.set(row.provider_id, (coursesByProvider.get(row.provider_id) ?? 0) + 1);
  }

  return data.map((provider, index) => ({
    id: provider.id,
    name: provider.name,
    organizationId: provider.workos_organization_id,
    ownerEmail: provider.contact_email,
    status: provider.status,
    createdAt: provider.created_at,
    memberCount: memberPages[index],
    courseCount: coursesByProvider.get(provider.id) ?? 0,
  }));
}

/**
 * Crea la corporación proveedora e invita a su jefe. A diferencia de las
 * empresas, si no se puede registrar en `providers` se deshace la
 * Organization: sin esa fila nadie podría entrar como proveedor, y dejarla
 * suelta sería una Organization huérfana.
 *
 * @param {{ name: string, adminName: string, adminEmail: string }} input validado con `createCompanySchema`
 */
export async function createProvider(input, invitedBy) {
  const workos = getWorkosClient();
  let organization;
  let provider;

  // Antes de crear nada: si el correo del jefe no puede recibir acceso (es de
  // otro proveedor, tiene una invitación pendiente en otro lado...), crear la
  // corporación dejaría una organización sin dueño que pueda entrar.
  try {
    const path = await resolveProviderMemberPath({ email: input.adminEmail });
    if (path.mode === 'blocked') return { ok: false, error: path.message };
  } catch (error) {
    console.error('No se pudo verificar el correo del jefe del proveedor:', error);
    return { ok: false, error: 'No pudimos verificar el correo. Inténtalo nuevamente.' };
  }

  try {
    organization = await workos.organizations.createOrganization({ name: input.name });

    const { data, error } = await providers()
      .insert({
        name: input.name,
        workos_organization_id: organization.id,
        contact_email: input.adminEmail,
        status: 'active',
      })
      .select('id')
      .single();
    if (error) {
      await workos.organizations.deleteOrganization(organization.id).catch((e) => console.error('No se pudo deshacer la organización:', e));
      throw error;
    }
    provider = data;

    // Después de registrarlo, para que la caché ya la excluya de las empresas.
    invalidateOrganizationsCache();
    invalidateProviderCache();
    invalidateProviderPeople();
  } catch (error) {
    console.error('Error al crear el proveedor:', error);
    return { ok: false, error: 'No pudimos crear el proveedor. Verifica la información e inténtalo nuevamente.' };
  }

  const added = await addProviderMember({
    provider: { id: provider.id, organizationId: organization.id, name: organization.name },
    email: input.adminEmail,
    name: input.adminName,
    role: 'owner',
    invitedById: invitedBy?.id,
  });

  return {
    ok: true,
    data: {
      id: provider.id,
      name: organization.name,
      ownerEmail: input.adminEmail,
      status: 'active',
      invitationSent: added.ok,
      accessGranted: Boolean(added.accessGranted),
    },
  };
}

const ROLE_SLUG_BY_MEMBER_ROLE = { owner: 'provider_admin', instructor: 'provider_instructor' };

/**
 * Agrega a alguien (jefe `owner` o profesor `instructor`) a un proveedor. Si ya
 * tiene cuenta en otra organización se le da acceso directo (provider_members,
 * sin segunda membresía en WorkOS); si no, se le manda la invitación nativa.
 * Lo usan la creación del proveedor, el reenvío y, después, el equipo del propio proveedor.
 *
 * @param {{ provider: { id: string, organizationId: string, name: string }, email: string, name?: string, role: 'owner' | 'instructor', invitedById?: string }} input
 * @returns {Promise<{ ok: boolean, accessGranted?: boolean, error?: string }>}
 */
// Lo que ve quien NO es del equipo de Clarity cuando el correo no se puede invitar: no dice si existe ni en qué organización está.
export const NEUTRAL_INVITE_FAILURE = 'No pudimos invitar a ese correo. Si crees que es un error, escribe al equipo de Clarity.';

/**
 * `external: true` cuando quien invita es el jefe de una corporación (no el equipo de Clarity). Esa persona solo puede
 * invitar por correo a quien no tiene cuenta: darle acceso directo a alguien que ya es de otra organización, o contarle
 * en qué organización está un correo, cruzaría el límite entre empresas.
 */
export async function addProviderMember({ provider, email, name, role, invitedById, external = false }) {
  let path;
  try {
    path = await resolveProviderMemberPath({ email, organizationId: provider.organizationId, providerId: provider.id });
  } catch (error) {
    console.error('No se pudo verificar el correo del miembro del proveedor:', error);
    return { ok: false, error: 'No pudimos verificar el correo. Inténtalo nuevamente.' };
  }

  if (external && (path.mode === 'grant' || (path.mode === 'blocked' && path.kind !== 'same_org'))) {
    return { ok: false, error: NEUTRAL_INVITE_FAILURE };
  }
  if (path.mode === 'blocked') return { ok: false, error: path.message };

  if (path.mode === 'grant') {
    const { error } = await supabase
      .from('provider_members')
      .insert({ provider_id: provider.id, user_id: path.userId, role });
    if (error) {
      console.error('No se pudo dar acceso de proveedor:', error);
      return { ok: false, error: 'No pudimos habilitar el acceso. Inténtalo nuevamente.' };
    }
    invalidateProviderAccess(path.workosUserId);
    return { ok: true, accessGranted: true };
  }

  const invitation = await inviteProviderMember({
    organizationId: provider.organizationId,
    providerName: provider.name,
    email,
    name,
    roleSlug: ROLE_SLUG_BY_MEMBER_ROLE[role],
    invitedById,
  });
  if (!invitation.ok) {
    const message = invitation.reason === 'duplicate' ? 'Ya hay una invitación vigente para este correo.' : invitation.detail ?? 'No pudimos enviar la invitación.';
    return { ok: false, error: message };
  }
  return { ok: true, accessGranted: false };
}

/** Invita (invitación nativa) al jefe (`provider_admin`) o a un profesor (`provider_instructor`) de una corporación. */
export async function inviteProviderMember({ organizationId, providerName, email, name, roleSlug, invitedById }) {
  await expireStaleInvitations(organizationId);
  const issued = await issueInvitation({
    organizationId,
    email,
    name: name || email.split('@')[0],
    companyName: providerName,
    invitedById,
    roleSlug,
  });
  return { ok: issued.ok, reason: issued.ok ? undefined : issued.reason, detail: issued.detail };
}

export async function setProviderStatus(providerId, status) {
  const { data, error } = await providers().update({ status }).eq('id', providerId).select('workos_organization_id').maybeSingle();
  // Sin error y sin fila: el proveedor no existe (404), no es un fallo de la base.
  if (!error && !data) return { ok: false, status: 404, error: 'No encontramos ese proveedor.' };
  if (error) {
    console.error('No se pudo actualizar el estado del proveedor:', error);
    return { ok: false, error: 'No pudimos actualizar el estado del proveedor.' };
  }
  invalidateProviderCache(data.workos_organization_id);
  return { ok: true, data: undefined };
}

/**
 * Reintenta darle acceso al jefe de una corporación: reenvía la invitación o,
 * si el correo ya tiene cuenta en otra organización, le habilita el acceso directo.
 */
export async function resendProviderOwnerInvitation(providerId, invitedBy) {
  const { data, error } = await providers().select('id, name, contact_email, workos_organization_id').eq('id', providerId).maybeSingle();
  if (error || !data?.contact_email) return { ok: false, error: 'No encontramos ese proveedor.' };

  const added = await addProviderMember({
    provider: { id: data.id, organizationId: data.workos_organization_id, name: data.name },
    email: data.contact_email,
    role: 'owner',
    invitedById: invitedBy?.id,
  });
  if (!added.ok) return { ok: false, error: added.error };
  return { ok: true, data: { accessGranted: Boolean(added.accessGranted) } };
}
