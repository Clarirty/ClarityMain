import { supabase } from '../config/supabase.js';
import { getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { listProviderOrganizationIds } from './providerService.js';
import { escapeLike } from '../utils/escapeLike.js';
import { listAllWorkos } from '../utils/workosPages.js';

/**
 * Regla del sistema: una persona (un correo) pertenece a UNA sola
 * organización. El login y el rol salen del token de una organización
 * concreta; con dos membresías WorkOS pide elegir una y el callback siempre
 * elige la interna de Clarity, así que la persona no podría entrar ni a una
 * ni a la otra. Por eso se rechaza ANTES de invitar (y otra vez al aceptar,
 * por si la situación cambió mientras la invitación estaba pendiente).
 *
 * Dos modos:
 *  - Invitar a un PROVEEDOR (`toProvider`): el correo no puede existir en
 *    ningún otro lado (equipo, empresa, otro proveedor, invitación pendiente
 *    o cuenta en `public.users`).
 *  - Invitar a una empresa o al equipo: no cambia nada de lo que ya se
 *    permitía; solo se rechaza si el correo es de un proveedor (los
 *    proveedores no pueden ser empleados ni administradores).
 *
 * Todo falla cerrado: si no se puede verificar, el llamador no invita.
 */

const PROVIDER_ROLE_PREFIX = 'provider_';
export const isProviderInvitationRole = (roleSlug) => typeof roleSlug === 'string' && roleSlug.startsWith(PROVIDER_ROLE_PREFIX);

const MESSAGES = {
  team: 'Este correo pertenece al equipo de Clarity. Usa otro correo para el proveedor.',
  company: 'Este correo ya pertenece a una empresa cliente. Cada persona solo puede estar en una organización: usa otro correo.',
  provider_other: 'Este correo ya pertenece a otra corporación proveedora. Cada persona solo puede estar en una organización: usa otro correo.',
  user: 'Este correo ya tiene una cuenta en la plataforma. Cada persona solo puede estar en una organización: usa otro correo.',
  pending: 'Este correo ya tiene una invitación pendiente en otra organización. Espera a que la responda o usa otro correo.',
  not_signed_in: 'Esta persona todavía no ha entrado a Clarity. Pídale que inicie sesión una vez y vuelva a intentarlo.',
  same_org: 'Esta persona ya es miembro de esta corporación.',
  provider: 'Este correo pertenece a una corporación proveedora: no puede ser empleado ni administrador de una empresa. Usa otro correo.',
};

const conflict = (kind) => ({ kind, message: MESSAGES[kind] });

/** Correos de todas las personas con membresía en una organización de proveedor, cacheado 30s. */
const providerPeople = createTtlCache(async () => {
  const providerOrgIds = await listProviderOrganizationIds();
  if (providerOrgIds.length === 0) return { orgIds: providerOrgIds, emails: new Set() };

  const workos = getWorkosClient();
  const emails = new Set();

  // Solo quienes tienen membresía NATIVA en una organización de proveedor.
  // Quien tiene acceso por tabla (provider_members) conserva su empresa y
  // puede seguir siendo empleado/admin, así que no cuenta acá.
  const pages = await Promise.all(
    providerOrgIds.map((organizationId) =>
      listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId, statuses: ['active', 'inactive', 'pending'], ...options }))
    )
  );
  const userIds = [...new Set(pages.flatMap((page) => page.data.map((membership) => membership.userId)))];
  const users = await Promise.all(userIds.map((userId) => workos.userManagement.getUser(userId)));
  for (const user of users) emails.add(user.email.toLowerCase());

  return { orgIds: providerOrgIds, emails };
}, 30_000);

export function invalidateProviderPeople() {
  providerPeople.invalidateAll();
}

async function pendingInvitationOrgIds(email, { excludeOrganizationId, ignoreInvitationId } = {}) {
  let query = supabase
    .from('user_invitations')
    .select('id, workos_organization_id')
    .ilike('email', escapeLike(email))
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString());
  if (excludeOrganizationId) query = query.neq('workos_organization_id', excludeOrganizationId);
  if (ignoreInvitationId) query = query.neq('id', ignoreInvitationId);

  const { data, error } = await query;
  if (error) throw error;
  return data.map((row) => row.workos_organization_id);
}

async function findProviderInviteConflict(email, organizationId, ignoreInvitationId) {
  const workos = getWorkosClient();
  const providerOrgIds = new Set(await listProviderOrganizationIds());
  const clarityOrgId = getClarityOrganizationId();

  const users = await workos.userManagement.listUsers({ email, limit: 1 });
  const user = users.data[0];
  if (user) {
    const memberships = await workos.userManagement.listOrganizationMemberships({
      userId: user.id,
      statuses: ['active', 'inactive', 'pending'],
      limit: 100,
    });
    for (const membership of memberships.data) {
      if (membership.organizationId === organizationId) return conflict('same_org');
      if (membership.organizationId === clarityOrgId) return conflict('team');
      return conflict(providerOrgIds.has(membership.organizationId) ? 'provider_other' : 'company');
    }
  }

  const pending = await pendingInvitationOrgIds(email, { excludeOrganizationId: organizationId, ignoreInvitationId });
  if (pending.length > 0) return conflict('pending');

  const { data: lmsUser, error } = await supabase.from('users').select('id').ilike('email', escapeLike(email)).limit(1);
  if (error) throw error;
  if (lmsUser.length > 0) return conflict('user');

  return null;
}

async function findProviderEmailConflict(email, ignoreInvitationId) {
  const { orgIds, emails } = await providerPeople.get();
  if (orgIds.length === 0) return null;
  if (emails.has(email)) return conflict('provider');

  const { data, error } = await supabase
    .from('user_invitations')
    .select('id')
    .ilike('email', escapeLike(email))
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .in('workos_organization_id', orgIds)
    .neq('id', ignoreInvitationId ?? '00000000-0000-0000-0000-000000000000')
    .limit(1);
  if (error) throw error;
  return data.length > 0 ? conflict('provider') : null;
}

/**
 * @param {{ email: string, organizationId?: string, toProvider: boolean, ignoreInvitationId?: string }} input
 * @returns {Promise<null | { kind: string, message: string }>} `null` si el correo está libre.
 * @throws si no se pudo verificar (el llamador no debe invitar).
 */
export function findEmailConflict({ email, organizationId, toProvider, ignoreInvitationId }) {
  const normalized = email.trim().toLowerCase();
  return toProvider
    ? findProviderInviteConflict(normalized, organizationId, ignoreInvitationId)
    : findProviderEmailConflict(normalized, ignoreInvitationId);
}

/**
 * Cómo darle acceso de proveedor (jefe o profesor) a un correo:
 *  - `grant`:   la persona ya tiene cuenta en otra organización (empresa o
 *               equipo). No se le crea una segunda membresía (rompería su
 *               login): se le habilita el acceso por tabla (provider_members).
 *  - `invite`:  no tiene cuenta en ningún lado: invitación nativa por correo.
 *  - `blocked`: ya es de un proveedor, tiene una invitación pendiente en otra
 *               organización o una cuenta sin membresía; se explica por qué.
 *
 * `organizationId`/`providerId` son del proveedor al que se agrega la
 * persona (si ya existe), para distinguir "ya es miembro de este" de "es de otro".
 *
 * `userId` es el id de la persona en `users`; `workosUserId`, el de WorkOS.
 *
 * @returns {Promise<{ mode: 'grant', userId: string, workosUserId: string } | { mode: 'invite' } | { mode: 'blocked', message: string }>}
 * @throws si no se pudo verificar (el llamador no debe continuar).
 */
export async function resolveProviderMemberPath({ email, organizationId, providerId }) {
  const normalized = email.trim().toLowerCase();
  const workos = getWorkosClient();
  const blocked = (kind) => ({ mode: 'blocked', kind, message: MESSAGES[kind] });

  const users = await workos.userManagement.listUsers({ email: normalized, limit: 1 });
  const user = users.data[0];

  if (user) {
    const memberships = await workos.userManagement.listOrganizationMemberships({
      userId: user.id,
      statuses: ['active', 'inactive', 'pending'],
      limit: 100,
    });

    if (memberships.data.length > 0) {
      const providerOrgIds = new Set(await listProviderOrganizationIds());
      for (const membership of memberships.data) {
        if (membership.organizationId === organizationId) return blocked('same_org');
        if (providerOrgIds.has(membership.organizationId)) return blocked('provider_other');
      }

      const { data: person, error } = await supabase
        .from('users')
        .select('id, provider_members(provider_id)')
        .eq('workos_user_id', user.id)
        .maybeSingle();
      if (error) throw error;
      const existing = person?.provider_members?.[0] ?? person?.provider_members;
      if (existing?.provider_id) return blocked(existing.provider_id === providerId ? 'same_org' : 'provider_other');

      if ((await pendingInvitationOrgIds(normalized)).length > 0) return blocked('pending');
      if (!person) return blocked('not_signed_in');

      return { mode: 'grant', userId: person.id, workosUserId: user.id };
    }
  }

  // Sin cuenta en WorkOS (o sin ninguna membresía): invitación nativa, con las
  // mismas verificaciones de siempre (invitación pendiente, cuenta en public.users).
  const conflict = await findProviderInviteConflict(normalized, organizationId);
  return conflict ? blocked(conflict.kind) : { mode: 'invite' };
}
