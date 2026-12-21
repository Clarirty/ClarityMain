import { supabase } from '../config/supabase.js';
import { createTtlCache } from '../utils/ttlCache.js';

/**
 * Roles de WorkOS de una corporación proveedora, y cómo se llaman dentro de
 * la plataforma. Los slugs tienen que coincidir exactamente con los creados
 * en WorkOS → Roles.
 */
export const PROVIDER_ROLE_SLUGS = {
  provider_admin: 'owner',
  provider_instructor: 'instructor',
};

export const isProviderRoleSlug = (slug) => Object.hasOwn(PROVIDER_ROLE_SLUGS, slug);

/**
 * Proveedor registrado para una Organization de WorkOS, o `null`.
 *
 * Cacheado 60s (mismo tradeoff que las demás membresías: lo consulta
 * `requireAuth` en cada request). Ante un error de lectura NO se concede
 * nada: devuelve `null`, o sea que falla cerrado.
 */
const providerByOrganization = createTtlCache(async (organizationId) => {
  const { data, error } = await supabase
    .from('providers')
    .select('id, name, status, workos_organization_id')
    .eq('workos_organization_id', organizationId)
    .maybeSingle();

  // Si lanza, la caché NO guarda nada: un fallo pasajero no se queda 60 s como «sin proveedor».
  if (error) throw error;
  return data ?? null;
}, 60_000);

export async function getProviderByOrganization(organizationId) {
  if (!organizationId) return null;
  try {
    return await providerByOrganization.get(organizationId);
  } catch (error) {
    console.error('[providers] No se pudo leer el proveedor:', error.message);
    return null; // falla cerrado, pero sin cachearlo
  }
}

/**
 * IDs de las Organizations de WorkOS que son proveedores. Sirve para sacarlas
 * de los listados de empresas clientes (ver config/workos.js): un proveedor y
 * una empresa son cosas distintas aunque ambos sean Organizations.
 */
export async function listProviderOrganizationIds() {
  const { data, error } = await supabase.from('providers').select('workos_organization_id');
  if (error) {
    console.error('[providers] No se pudo leer la lista de proveedores:', error.message);
    return [];
  }
  return data.map((row) => row.workos_organization_id);
}

export function invalidateProviderCache(organizationId) {
  if (organizationId) providerByOrganization.invalidate(organizationId);
  else providerByOrganization.invalidateAll();
}

/**
 * Acceso de proveedor por tabla (`provider_members`): para personas que ya
 * pertenecen a otra organización y por eso no pueden tener una segunda
 * membresía en WorkOS. Solo cuenta si el proveedor está activo.
 * Cacheado 60s por usuario de WorkOS; falla cerrado (error de lectura = sin acceso).
 */
const accessByUser = createTtlCache(async (workosUserId) => {
  const { data, error } = await supabase
    .from('provider_members')
    .select('role, provider_id, providers (name, status, workos_organization_id), users!inner(workos_user_id)')
    .eq('users.workos_user_id', workosUserId)
    .maybeSingle();

  if (error) throw error;
  if (!data?.providers || data.providers.status !== 'active') return null;

  return {
    providerId: data.provider_id,
    providerName: data.providers.name,
    providerStatus: data.providers.status,
    organizationId: data.providers.workos_organization_id,
    providerRole: data.role,
  };
}, 60_000);

export async function resolveProviderTableAccess(auth) {
  if (auth?.kind !== 'workos' || !auth.userId) return null;
  try {
    return await accessByUser.get(auth.userId);
  } catch (error) {
    console.error('[providers] No se pudo leer el acceso de proveedor:', error.message);
    return null; // falla cerrado, pero sin cachearlo
  }
}

export function invalidateProviderAccess(userId) {
  if (userId) accessByUser.invalidate(userId);
  else accessByUser.invalidateAll();
}

/**
 * Contexto de proveedor para una sesión, o `null` si no corresponde.
 * Exige las DOS condiciones: rol `provider_*` en el token y que la
 * organización de ese mismo token esté registrada como proveedor.
 */
export async function resolveProviderContext(auth) {
  if (auth?.kind !== 'workos' || !isProviderRoleSlug(auth.workosRole)) return null;

  const provider = await getProviderByOrganization(auth.organizationId);
  if (!provider) return null;

  return {
    providerId: provider.id,
    providerName: provider.name,
    providerStatus: provider.status,
    organizationId: provider.workos_organization_id,
    providerRole: PROVIDER_ROLE_SLUGS[auth.workosRole],
  };
}
