import { supabase } from '../config/supabase.js';
import { getCachedOrganizations, getWorkosClient, invalidateOrganizationsCache } from '../config/workos.js';
import { findEmailConflict } from './accountConflictService.js';
import { invalidateAccountStatus } from './identityService.js';
import { createLmsCompany } from './lmsSyncService.js';
import { inviteCompanyAdmin } from './invitationService.js';
import { deleteMembership } from './membershipService.js';
import { getAllMemberships } from './workosDataService.js';
import { listAllWorkos } from '../utils/workosPages.js';

/**
 * Empresas = Organizations de WorkOS; el correo de administrador y el estado
 * operativo son datos propios de Clarity Learning y viven en `companies`.
 */

/**
 * Trae, para un conjunto de Organizations de WorkOS, sus datos en `companies`
 * (admin_email, status, admins_train). Si una organización todavía no tiene
 * fila, se le asignan valores por defecto en vez de romper el listado.
 */
async function getCompanyExtensions(organizationIds) {
  const { data, error } = await supabase
    .from('companies')
    .select('workos_organization_id, admin_email, status, admins_train')
    .in('workos_organization_id', organizationIds);

  if (error) {
    console.error('No se pudo leer la extensión de empresas en Supabase:', error);
    return new Map();
  }

  return new Map(data.map((row) => [row.workos_organization_id, { adminEmail: row.admin_email, status: row.status, adminsTrain: row.admins_train }]));
}

/**
 * El conteo de miembros sale de `getAllMemberships()`, compartida (deduped
 * por request) con `listUsers()` — cuando ambas se piden juntas no se
 * duplica la misma llamada a WorkOS por cada organización.
 */
export async function listCompanies(req) {
  const organizations = await getCachedOrganizations();
  const [memberships, extensions] = await Promise.all([
    getAllMemberships(req),
    getCompanyExtensions(organizations.map((org) => org.id)),
  ]);

  const activeCountByOrg = new Map();
  for (const membership of memberships) {
    if (membership.status !== 'active') continue;
    activeCountByOrg.set(membership.organizationId, (activeCountByOrg.get(membership.organizationId) ?? 0) + 1);
  }

  return organizations.map((org) => {
    const extension = extensions.get(org.id);
    return {
      id: org.id,
      name: org.name,
      memberCount: activeCountByOrg.get(org.id) ?? 0,
      createdAt: org.createdAt,
      adminEmail: extension?.adminEmail ?? null,
      status: extension?.status ?? 'active',
      adminsTrain: extension?.adminsTrain ?? false,
    };
  });
}

/**
 * Solo `{id, name}` de cada empresa, para selectores. No cruza membresías ni
 * Supabase — un selector no necesita conteos ni estado.
 */
export async function listCompanyOptions() {
  const organizations = await getCachedOrganizations();
  return organizations.map(({ id, name }) => ({ id, name }));
}

/** ¿Es una empresa cliente? Excluye la Organization interna y las de proveedores. */
export async function isClientOrganization(organizationId) {
  const organizations = await getCachedOrganizations();
  return organizations.some((org) => org.id === organizationId);
}

export async function getCompany(organizationId) {
  const organizations = await getCachedOrganizations();
  const org = organizations.find((o) => o.id === organizationId);
  if (!org) return null;

  const extensions = await getCompanyExtensions([org.id]);
  const extension = extensions.get(org.id);
  return {
    id: org.id,
    name: org.name,
    createdAt: org.createdAt,
    adminEmail: extension?.adminEmail ?? null,
    status: extension?.status ?? 'active',
    adminsTrain: extension?.adminsTrain ?? false,
  };
}

/** Capacidad de creación de cursos de una empresa de WorkOS. */
export async function getCompanyCourseCapacity(organizationId) {
  const { data: company, error } = await supabase.from('companies')
    .select('id, course_creation_limit')
    .eq('workos_organization_id', organizationId)
    .maybeSingle();
  if (error) throw error;
  if (!company) return null;

  const { count, error: countError } = await supabase.from('courses')
    .select('id', { count: 'exact', head: true })
    .eq('owner_company_id', company.id);
  if (countError) throw countError;
  return { companyId: company.id, limit: company.course_creation_limit, used: count ?? 0 };
}

/** @param {{ name: string, adminName: string, adminEmail: string }} input ya validado con `createCompanySchema` */
export async function createCompany(input, invitedBy) {
  const workos = getWorkosClient();

  // Antes de crear la organización: un proveedor no puede ser responsable de una empresa.
  try {
    const conflict = await findEmailConflict({ email: input.adminEmail, toProvider: false });
    if (conflict) return { ok: false, error: conflict.message };
  } catch (error) {
    console.error('No se pudo verificar el correo del responsable:', error);
    return { ok: false, error: 'No pudimos verificar el correo. Inténtalo nuevamente.' };
  }

  try {
    const organization = await workos.organizations.createOrganization({ name: input.name });

    // Fila de la empresa, referenciada por el ID de WorkOS. Si esto falla no
    // revertimos la organización: WorkOS sigue siendo la fuente de verdad. La
    // empresa nace inactiva: pasa a activa cuando su administrador acepta la
    // invitación y alguien lo confirma (ver setCompanyStatus).
    await createLmsCompany(input.name, organization.id, { admin_email: input.adminEmail, status: 'inactive' });

    // Invitación al administrador de la empresa (token propio + Resend, con
    // rol `admin`). Si el envío falla, la empresa ya quedó creada (en WorkOS
    // es la fuente de verdad); se registra el error mas no se revierte la
    // creación, y se puede volver a invitar desde el panel de la empresa.
    const invitation = await inviteCompanyAdmin({
      organizationId: organization.id,
      companyName: organization.name,
      adminEmail: input.adminEmail,
      adminName: input.adminName,
      invitedById: invitedBy?.id,
    });

    invalidateOrganizationsCache();

    return {
      ok: true,
      data: {
        id: organization.id,
        name: organization.name,
        createdAt: organization.createdAt,
        adminEmail: input.adminEmail,
        status: 'inactive',
        invitationSent: invitation.ok,
      },
    };
  } catch (error) {
    console.error('Error al crear la empresa en WorkOS:', error);
    return { ok: false, error: 'No pudimos crear la empresa. Verifica la información e inténtalo nuevamente.' };
  }
}

/**
 * Borrado real y permanente de una empresa — a diferencia de
 * `setCompanyStatus`, esto no se puede deshacer. Saca a todos sus miembros
 * (reutiliza `deleteMembership`, así cada persona que se queda sin ninguna
 * membresía en ningún lado también recupera un perfil limpio — ver la nota
 * en membershipService.js), borra la Organization de WorkOS y su fila en
 * `companies`, con la que caen en cascada sus invitaciones, cargos, nómina,
 * cargas por Excel, grupos y cursos propios.
 *
 * No borra los tickets ni las cuentas de esa empresa: les saca la referencia
 * (`company_id: null`) para no perder el historial de soporte.
 */
export async function deleteCompany(organizationId) {
  const workos = getWorkosClient();

  try {
    // Todas las membresías (no solo las primeras 100) antes de borrar la organización.
    const memberships = await listAllWorkos((options) => workos.userManagement.listOrganizationMemberships({ organizationId, statuses: ['active', 'inactive', 'pending'], ...options }));
    for (const membership of memberships.data) {
      await deleteMembership(membership.id, organizationId);
    }

    // Primero lo reversible en Supabase, con cada error comprobado: `users.company_id` y
    // `support_tickets.company_id` son ON DELETE CASCADE, así que si el desvínculo falla
    // y se borrara la empresa igual, caerían con ella las cuentas, tickets, inscripciones y exámenes.
    const { data: lmsCompany, error: lookupError } = await supabase.from('companies').select('id').eq('workos_organization_id', organizationId).maybeSingle();
    if (lookupError) throw lookupError;
    if (lmsCompany) {
      const tickets = await supabase.from('support_tickets').update({ company_id: null }).eq('company_id', lmsCompany.id);
      if (tickets.error) throw tickets.error;
      const users = await supabase.from('users').update({ company_id: null, position_id: null, selected_position_id: null }).eq('company_id', lmsCompany.id);
      if (users.error) throw users.error;
      const removed = await supabase.from('companies').delete().eq('id', lmsCompany.id);
      if (removed.error) throw removed.error;
    }

    // Lo irreversible al final: si algo de arriba falló, la organización de WorkOS sigue en pie y se puede reintentar.
    await workos.organizations.deleteOrganization(organizationId);

    invalidateOrganizationsCache();
    return { ok: true, data: undefined };
  } catch (error) {
    console.error('Error al eliminar la empresa:', error);
    return { ok: false, error: 'No pudimos eliminar la empresa. Inténtalo nuevamente.' };
  }
}

/**
 * Activa o desactiva que los administradores de la empresa también se
 * capaciten: habilita en su panel el acceso a la vista de empleado, sin tocar su rol.
 */
export async function setAdminsTrain(organizationId, enabled) {
  const { data, error } = await supabase.from('companies').update({ admins_train: enabled }).eq('workos_organization_id', organizationId).select('id').maybeSingle();

  // Sin fila no hay cambio: no se responde «ok» por una empresa que no existe en el LMS.
  if (error || !data) {
    if (error) console.error('No se pudo actualizar la capacitación de administradores:', error);
    return { ok: false, error: 'No pudimos guardar el cambio.' };
  }
  return { ok: true, data: undefined };
}

/** Activa o suspende una empresa dentro de Clarity Learning (no en WorkOS). */
export async function setCompanyStatus(organizationId, status) {
  const { data, error } = await supabase.from('companies').update({ status }).eq('workos_organization_id', organizationId).select('id').maybeSingle();

  // Sin fila no hay cambio: antes se respondía «ok» aunque la empresa no existiera en el LMS.
  if (error || !data) {
    if (error) console.error('No se pudo actualizar el estado de la empresa:', error);
    return { ok: false, error: 'No pudimos actualizar el estado de la empresa.' };
  }

  invalidateAccountStatus();
  return { ok: true, data: undefined };
}
