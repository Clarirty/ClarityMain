import { randomBytes } from 'crypto';

import { getAuthEnv } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { getWorkosClient } from '../config/workos.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { findEmailConflict, isProviderInvitationRole } from './accountConflictService.js';
import { sendInvitationEmail } from './invitationEmailService.js';
import { escapeLike } from '../utils/escapeLike.js';
import { listAllWorkos } from '../utils/workosPages.js';
import { assignInBackground } from './diagnostic/assignment/index.js';
import { findCompanyId } from './companies/companyLookup.js';
import { findPositionId } from './people/userPosition.js';

const INVITATION_EXPIRES_IN_DAYS = 14;
const POSITION_NOT_IN_CATALOG = 'Ese cargo no está en el catálogo de la empresa. Pídale a Clarity que lo agregue.';

/**
 * Miembros (activos/suspendidos) e invitaciones pendientes de una empresa.
 * Cacheados 30s por
 * organización: el panel deslizante de una empresa pide esto mismo segundos
 * antes de que alguien expanda a la página completa, y sin esto se repite la
 * misma llamada a WorkOS que acababa de resolverse.
 */
const membersCache = createTtlCache(async (organizationId) => {
  const workos = getWorkosClient();

  const [memberships, users, employeeRecords, lmsUsers] = await Promise.all([
    // Sin `statuses`, WorkOS solo devuelve las membresías activas — un
    // usuario suspendido desaparecería por completo de esta tabla en vez de
    // mostrarse como "Suspendido".
    listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId, statuses: ['active', 'inactive'], ...options })),
    listAllWorkos((options) => workos.userManagement.listUsers(options)),
    supabase
      .from('company_roster')
      .select('email, national_id, position:company_positions!company_roster_position_fkey(name), companies!inner(workos_organization_id)')
      .eq('companies.workos_organization_id', organizationId),
    // Para saber si a alguien le quedó `position_status: 'mismatch'` (ver
    // /onboarding/cargo) y mostrárselo al admin: sin esto, un conflicto de
    // cargo era invisible del lado de la empresa.
    supabase
      .from('users')
      .select('email, position_status, companies!users_company_id_fkey!inner(workos_organization_id)')
      .eq('companies.workos_organization_id', organizationId),
  ]);

  const userById = new Map(users.data.map((u) => [u.id, u]));

  if (employeeRecords.error) {
    console.error('No se pudieron leer los datos de empleados:', employeeRecords.error);
  }
  const employeeByEmail = new Map((employeeRecords.data ?? []).map((row) => [row.email.toLowerCase(), row]));

  if (lmsUsers.error) {
    console.error('No se pudo leer el estado de cargo de los usuarios:', lmsUsers.error);
  }
  const cargoStatusByEmail = new Map((lmsUsers.data ?? []).map((row) => [row.email.toLowerCase(), row.position_status]));

  return memberships.data.map((m) => {
    const user = userById.get(m.userId);
    const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    const email = user?.email ?? '';
    const employee = email ? employeeByEmail.get(email.toLowerCase()) : undefined;
    return {
      membershipId: m.id,
      userId: m.userId,
      name: name || email || 'Usuario',
      email,
      status: m.status,
      roleSlug: m.role?.slug ?? null,
      cedula: employee?.national_id ?? null,
      cargo: employee?.position?.name ?? null,
      cargoStatus: email ? cargoStatusByEmail.get(email.toLowerCase()) ?? null : null,
    };
  });
}, 30_000);

/**
 * Nada marca una invitación como vencida sola — la columna `status` tiene
 * `'expired'` como valor válido desde la migración original de ClarityAuth,
 * pero nunca se escribe. El efecto práctico: se queda en `'pending'` para
 * siempre, y como solo puede haber una invitación *pending* por correo y
 * empresa (índice único parcial), esa fila fantasma bloquea volver a invitar
 * a esa persona hasta que alguien la revoque a mano — sin ninguna pista en
 * la UI de que en realidad ya venció. Se corrige acá, de forma perezosa (al
 * leer, no con un cron): toda invitación pendiente vencida de esa empresa
 * pasa a `'expired'` antes de devolver la lista o de intentar crear una
 * nueva, así el índice único deja de verla como "pendiente".
 */
export async function expireStaleInvitations(organizationId) {
  const { error } = await supabase
    .from('user_invitations')
    .update({ status: 'expired' })
    .eq('workos_organization_id', organizationId)
    .eq('status', 'pending')
    .lt('expires_at', new Date().toISOString());

  if (error) console.error('No se pudieron marcar las invitaciones vencidas:', error);
}

const invitationsCache = createTtlCache(async (organizationId) => {
  await expireStaleInvitations(organizationId);

  // 'pending' y 'expired', no solo 'pending': si se filtraran las vencidas
  // acá, desaparecerían de la lista en el mismo momento en que
  // `expireStaleInvitations` las marca, y el admin nunca llegaría a ver el
  // badge de "Vencida" — solo notaría que la invitación "desapareció".
  const { data, error } = await supabase
    .from('user_invitations')
    .select('id, email, status, expires_at')
    .eq('workos_organization_id', organizationId)
    .in('status', ['pending', 'expired']);

  if (error) {
    console.error('No se pudieron leer las invitaciones de la empresa:', error);
    return [];
  }
  return data.map((row) => ({ id: row.id, email: row.email, status: row.status, expiresAt: row.expires_at }));
}, 30_000);

/**
 * Miembros activos/suspendidos de una empresa, para su pantalla de detalle.
 * Exportada (no solo la caché) porque otros módulos la reutilizan: admins
 * (equipo interno) y bulk-invitations (validar quién ya tiene acceso).
 */
export function listCompanyMembers(organizationId) {
  return membersCache.get(organizationId);
}

export function listCompanyInvitations(organizationId) {
  return invitationsCache.get(organizationId);
}

export function invalidateCompanyInvitations(organizationId) {
  invitationsCache.invalidate(organizationId);
}

export function invalidateCompanyMembers(organizationId) {
  membersCache.invalidate(organizationId);
}

/** Mensaje legible para cada `reason` que devuelve `issueInvitation`. */
export const INVITATION_ERROR_MESSAGES = {
  duplicate: 'Ya hay una invitación pendiente para ese correo en esta empresa.',
  insert_failed: 'No pudimos crear la invitación. Inténtalo nuevamente.',
  email_failed: 'No pudimos enviar el correo de invitación. Verifica el correo e inténtalo nuevamente.',
  email_in_use: 'Este correo ya pertenece a otra organización de Clarity. Cada persona solo puede estar en una: usa otro correo.',
  check_failed: 'No pudimos verificar el correo. Inténtalo nuevamente.',
};

/** Mensaje para el resultado fallido de `issueInvitation`: el detalle específico si lo hay, o el genérico del motivo. */
export const invitationErrorMessage = (issued) => issued.detail ?? INVITATION_ERROR_MESSAGES[issued.reason];

/**
 * Único lugar donde se crea una invitación: inserta la
 * fila en `user_invitations` (token de 14 días) y manda el correo por
 * Resend; si el correo falla, borra la fila para no dejar una "fantasma".
 * Quien invita debe llamar antes a `expireStaleInvitations` (una vez por
 * lote, no por fila) para liberar las vencidas del índice único. Lo usan la
 * invitación individual, el cargue por Excel, el equipo admin
 * interno y el responsable de una empresa nueva.
 *
 * @param {{ organizationId: string, email: string, name: string, companyName: string, invitedById?: string, roleSlug?: string }} input
 * @returns {Promise<{ ok: true } | { ok: false, reason: keyof typeof INVITATION_ERROR_MESSAGES }>}
 */
export async function issueInvitation({ organizationId, email, name, companyName, invitedById, roleSlug }) {
  // Un correo, una organización (ver accountConflictService.js). Si no se puede
  // verificar, no se invita: es preferible fallar a dejar entrar a alguien a dos organizaciones.
  try {
    const conflict = await findEmailConflict({ email, organizationId, toProvider: isProviderInvitationRole(roleSlug) });
    if (conflict) return { ok: false, reason: 'email_in_use', detail: conflict.message };
  } catch (error) {
    console.error('No se pudo verificar si el correo ya pertenece a otra organización:', error);
    return { ok: false, reason: 'check_failed' };
  }

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + INVITATION_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000);

  const { data: invitation, error: insertError } = await supabase
    .from('user_invitations')
    .insert({
      workos_organization_id: organizationId,
      email,
      name,
      token,
      invited_by: invitedById ?? null,
      expires_at: expiresAt.toISOString(),
      ...(roleSlug ? { role_slug: roleSlug } : {}),
    })
    .select('id')
    .single();

  if (insertError) {
    if (insertError.code === '23505') return { ok: false, reason: 'duplicate' };
    console.error('No se pudo crear la invitación:', insertError);
    return { ok: false, reason: 'insert_failed' };
  }

  try {
    await sendInvitationEmail({
      to: email,
      userName: name,
      companyName,
      acceptUrl: `${getAuthEnv().APP_URL}/accept-invite?token=${token}`,
    });
  } catch (error) {
    console.error('No se pudo enviar el correo de invitación:', error);
    await supabase.from('user_invitations').delete().eq('id', invitation.id);
    return { ok: false, reason: 'email_failed' };
  }

  invalidateCompanyInvitations(organizationId);
  return { ok: true };
}

/**
 * Quien ya tiene acceso (p. ej. el responsable de la empresa, que también se
 * capacita) no se invita otra vez: si aparece en la planta, su cargo se copia a
 * `users`, que es de donde lo lee su vista de empleado.
 */
export async function syncMemberCargo(companyId, email, positionId) {
  if (!positionId) return;
  const { data, error } = await supabase
    .from('users')
    .update({ position_id: positionId, selected_position_id: positionId, position_status: 'confirmed' })
    .eq('company_id', companyId)
    .ilike('email', escapeLike(email))
    .select('id');
  if (error) { console.error('No se pudo asignar el cargo a quien ya tiene acceso:', error); return; }
  // Su cargo quedó confirmado: se le entrega su examen (o se ajusta si cambió de cargo).
  for (const user of data || []) assignInBackground('member_cargo_synced', (assignment) => assignment.handleCargoChange(user.id));
}

/**
 * Invita a alguien a una empresa. Guarda la invitación en
 * `user_invitations` (no WorkOS Invitations — WorkOS no deja
 * desactivar su correo automático) y manda el correo por Resend.
 *
 * @param {{ cedula: string, name: string, cargo: string, email: string, organizationId: string }} input ya validado con `inviteUserSchema`
 * @param {{ id: string }} adminUser quien invita (identidad resuelta, `req.identity`)
 * @param {{ id: string, name: string }} company empresa destino
 */
export async function inviteUser(input, adminUser, company) {
  const { cedula, name, cargo, email, organizationId } = input;

  // El cargo tiene que ser del catálogo de la empresa (lo administra Clarity).
  const companyId = await findCompanyId(organizationId);
  const positionId = await findPositionId(companyId, cargo);
  if (!positionId) return { ok: false, error: POSITION_NOT_IN_CATALOG };

  const existingMembers = await listCompanyMembers(organizationId);
  const alreadyMember = existingMembers.some((member) => member.email.toLowerCase() === email && member.status === 'active');

  // La nómina va ANTES de mandar el correo: si no se pudiera guardar, no se invita a alguien que quedaría sin cédula
  // ni cargo registrados (y con un conflicto de cargo al entrar). Mismos datos que el cargue masivo (bulkInvitationService.js).
  const { error: rosterError } = await supabase
    .from('company_roster')
    .upsert(
      { company_id: companyId, email, national_id: cedula, full_name: name, position_id: positionId },
      { onConflict: 'company_id,email' }
    );
  if (rosterError) {
    console.error('No se pudieron guardar los datos del empleado:', rosterError);
    return { ok: false, error: 'No pudimos guardar los datos de la persona. Inténtalo nuevamente.' };
  }

  await expireStaleInvitations(organizationId);
  if (!alreadyMember) {
    const issued = await issueInvitation({
      organizationId,
      email,
      name,
      companyName: company.name,
      invitedById: adminUser?.id,
    });
    if (!issued.ok) {
      return { ok: false, error: invitationErrorMessage(issued) };
    }
  }

  if (alreadyMember) await syncMemberCargo(companyId, email, positionId);
  invalidateCompanyInvitations(organizationId);
  return { ok: true, data: undefined };
}

/**
 * Invitación al responsable (administrador) de una empresa recién creada.
 * Mismo flujo que `inviteUser` (token propio + correo por Resend) pero sin
 * cédula/cargo, y con `role_slug: 'admin'` para que `acceptInvitation` le cree
 * la membresía con ese rol. Antes salía por la invitación nativa de WorkOS,
 * que no pasaba por /accept-invite ni asignaba rol.
 */
export async function inviteCompanyAdmin({ organizationId, companyName, adminEmail, adminName, invitedById }) {
  const issued = await issueInvitation({
    organizationId,
    email: adminEmail,
    name: adminName || adminEmail.split('@')[0],
    companyName,
    invitedById,
    roleSlug: 'admin',
  });
  return { ok: issued.ok };
}

/**
 * Corrige el cargo que la empresa registró para alguien ya invitado — antes
 * solo se podía fijar una vez, al invitar (ver `inviteUser`/bulk upload), sin
 * ninguna forma de arreglarlo después. Sin esto, un conflicto de cargo
 * causado por un error de carga del lado de la empresa (no de la persona) no
 * se podía resolver de verdad: la persona quedaba bloqueada en
 * /cargo-conflict para siempre, porque nadie podía corregir el dato con el
 * que se la comparaba.
 *
 * Al guardar el nuevo valor, la próxima vez que se resuelva la identidad de
 * esa persona (`resolveLmsIdentity` → `reconcileCargoStatus`), si ahora
 * coincide con lo que ella ya había elegido, se desbloquea sola — no hace
 * falta ningún paso extra acá.
 */
export async function updateEmployeeCargo(organizationId, email, cargo) {
  const companyId = await findCompanyId(organizationId);
  const positionId = await findPositionId(companyId, cargo);
  if (!positionId) return { ok: false, error: POSITION_NOT_IN_CATALOG };
  const { error } = await supabase
    .from('company_roster')
    .update({ position_id: positionId })
    .eq('company_id', companyId)
    .eq('email', email.toLowerCase());

  if (error) {
    console.error('No se pudo actualizar el cargo registrado:', error);
    return { ok: false, error: 'No pudimos actualizar el cargo.' };
  }

  invalidateCompanyMembers(organizationId);
  return { ok: true, data: undefined };
}

export async function revokeInvitation(invitationId, organizationId) {
  const { error } = await supabase
    .from('user_invitations')
    .update({ status: 'revoked' })
    .eq('id', invitationId)
    .eq('workos_organization_id', organizationId)
    .eq('status', 'pending'); // una invitación ya aceptada no se puede "revocar"

  if (error) {
    console.error('Error al revocar la invitación:', error);
    return { ok: false, error: 'No pudimos revocar la invitación. Inténtalo nuevamente.' };
  }

  invalidateCompanyInvitations(organizationId);
  return { ok: true, data: undefined };
}
