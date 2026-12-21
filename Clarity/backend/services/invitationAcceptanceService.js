import { getAuthEnv } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { getCachedOrganizations, getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { findEmailConflict, invalidateProviderPeople } from './accountConflictService.js';
import { setCompanyStatus } from './companyAdminService.js';
import { linkLmsUser } from './lmsSyncService.js';
import { isProviderRoleSlug } from './providerService.js';

export async function fetchInvitation(token) {
  const { data } = await supabase
    .from('user_invitations')
    .select('id, token, email, name, status, expires_at, workos_organization_id, role_slug')
    .eq('token', token)
    .maybeSingle();
  return data;
}

/** Devuelve una invitación aceptada a pendiente para poder reintentar. */
async function releaseInvitation(invitationId) {
  const { error } = await supabase
    .from('user_invitations')
    .update({ status: 'pending', accepted_at: null })
    .eq('id', invitationId)
    .eq('status', 'accepted');
  if (error) console.error('[auth] No se pudo devolver la invitación a pendiente:', error);
}

/**
 * Quien autoriza no es un admin logueándose: es alguien aceptando su
 * invitación a una empresa (o al equipo admin). No le guardamos sesión de
 * este panel — solo confirmamos que el correo coincide con el invitado y le
 * creamos la Organization Membership directo en WorkOS.
 */
export async function acceptInvitation(req, res, invitation, user) {
  const env = getAuthEnv();
  const back = (path, params) => res.redirect(`${env.APP_URL}${path}?${new URLSearchParams(params)}`);

  if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    return back('/accept-invite', { token: invitation.token, error: 'email_mismatch' });
  }

  // La situación pudo cambiar mientras la invitación esperaba (p. ej. la misma
  // persona fue invitada además a otra organización y aceptó primero allá).
  // Con dos membresías no podría volver a iniciar sesión, así que se corta acá.
  try {
    const conflict = await findEmailConflict({
      email: user.email,
      organizationId: invitation.workos_organization_id,
      toProvider: isProviderRoleSlug(invitation.role_slug),
      ignoreInvitationId: invitation.id,
    });
    if (conflict && conflict.kind !== 'same_org') {
      return back('/accept-invite', { token: invitation.token, error: 'account_conflict' });
    }
  } catch (error) {
    console.error('[auth] No se pudo verificar el correo al aceptar la invitación:', error);
    return back('/accept-invite', { token: invitation.token, error: 'membership_failed' });
  }

  // Se reclama la invitación ANTES de crear nada, con una escritura condicionada
  // a que siga pendiente: de dos peticiones simultáneas (doble clic, dos
  // pestañas) o de una revocación que llega en medio, solo una puede continuar.
  const { data: claimed, error: claimError } = await supabase
    .from('user_invitations')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', invitation.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (claimError) {
    console.error('[auth] No se pudo reclamar la invitación:', claimError);
    return back('/accept-invite', { token: invitation.token, error: 'membership_failed' });
  }
  if (!claimed) {
    // Otra petición se adelantó: si ya la aceptó, el objetivo está cumplido y no
    // se repite nada; si la revocaron o venció, la pantalla muestra ese estado.
    const current = await fetchInvitation(invitation.token);
    if (current?.status === 'accepted') return back('/accept-invite/success', {});
    return back('/accept-invite', { token: invitation.token });
  }

  const workos = getWorkosClient();
  try {
    await workos.userManagement.createOrganizationMembership({
      organizationId: invitation.workos_organization_id,
      userId: user.id,
      ...(invitation.role_slug ? { roleSlug: invitation.role_slug } : {}),
    });
  } catch (error) {
    // Si ya era miembro (p. ej. aceptó, se le revocó el acceso y usa el
    // mismo enlace), no lo tratamos como error — el objetivo (tener acceso)
    // ya se cumple.
    const alreadyMember = error instanceof Error && /already.*member|membership.*exist/i.test(error.message);
    if (!alreadyMember) {
      console.error('[auth] No se pudo crear la membresía al aceptar la invitación:', error);
      // La invitación vuelve a quedar pendiente para que se pueda reintentar.
      await releaseInvitation(invitation.id);
      return back('/accept-invite', { token: invitation.token, error: 'membership_failed' });
    }
  }

  invalidateProviderPeople();

  // El responsable de una empresa nueva acepta su invitación: la empresa
  // (que nace inactiva) pasa a activa, así puede completar el cuestionario de
  // información de la empresa. Suspenderla después sigue siendo manual.
  if (invitation.role_slug === 'admin' && invitation.workos_organization_id !== getClarityOrganizationId()) {
    const activation = await setCompanyStatus(invitation.workos_organization_id, 'active');
    if (!activation.ok) console.error('[auth] No se pudo activar la empresa al aceptar la invitación del responsable.');
  }

  // Vincula (o crea) la persona de una empresa cliente. El equipo interno y los
  // proveedores (rol `provider_*`) no son de ninguna empresa: su fila en `users`
  // se crea al entrar por primera vez (ver identityService.ensureLmsUser).
  if (invitation.workos_organization_id !== getClarityOrganizationId() && !isProviderRoleSlug(invitation.role_slug)) {
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
    try {
      await linkLmsUser({
        email: user.email,
        fullName,
        workosUserId: user.id,
        workosOrganizationId: invitation.workos_organization_id,
      });
    } catch (error) {
      // Con la membresía ya creada pero sin fila en el LMS, la persona quedaría con sesión y sin acceso, y con el
      // enlace gastado. La invitación vuelve a pendiente: al reintentar, "ya es miembro" no es error y se vincula.
      console.error('[auth] No se pudo vincular a la persona con el LMS al aceptar la invitación:', error);
      await releaseInvitation(invitation.id);
      return back('/accept-invite', { token: invitation.token, error: 'membership_failed' });
    }
  }

  const organizations = await getCachedOrganizations();
  const company = organizations.find((org) => org.id === invitation.workos_organization_id);
  return back('/accept-invite/success', company ? { company: company.name } : {});
}
