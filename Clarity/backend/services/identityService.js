import { supabase } from '../config/supabase.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { isCompanyContextCompleted } from './companyContextService.js';
import { resolveProviderContext, resolveProviderTableAccess } from './providerService.js';
import { escapeLike } from '../utils/escapeLike.js';
import { assignInBackground } from './diagnostic/assignment/index.js';
import { USER_POSITION_COLUMNS, withPositionNames } from './people/userPosition.js';

/**
 * Traduce una identidad de WorkOS al modelo de roles del LMS.
 *
 * Los cuatro valores de `users.role` (`Developer` | `Admin` | `Usuario` |
 * `Provider`) están fijados por un constraint en la base: cualquier otro
 * string hace fallar el insert. Por eso el mapeo se hace acá, en un solo
 * lugar, y no disperso en cada ruta. Toda persona tiene fila en `users`,
 * también los proveedores (sin empresa; su proveedor está en provider_members).
 *
 * Orden de precedencia, de más fuerte a más débil:
 *   1. Membresía activa en la Organization interna  -> Developer
 *   2. Rol `provider_*` Y organización registrada
 *      como proveedor                               -> Provider
 *   3. Rol `admin` en la membresía de su empresa    -> Admin
 *   4. Lo que ya diga `public.users.role`           -> tal cual
 *
 * Si no matchea ninguna de las tres, `resolveLmsIdentity` devuelve `null` en
 * vez de un "Usuario" por defecto: significa que se autenticó de verdad
 * contra WorkOS pero nunca aceptó ninguna invitación real (nadie llamó a
 * `linkLmsUser`), así que no tiene ninguna fila en `public.users` ni
 * membresía en ningún lado. Antes esto era casi imposible de alcanzar
 * (WorkOS rechazaba el login de alguien que no existiera ahí todavía) —
 * dejó de serlo cuando se empezó a pre-crear el User en WorkOS al invitar,
 * así que ahora si hace falta cerrar la puerta acá.
 *
 * Las cuentas de empresas se vinculan al aceptar una invitación. El equipo
 * interno y los proveedores no pasan por ese flujo: tras verificar su
 * membresía en WorkOS, se crea su fila si aún no existe. Cursos y revisiones
 * necesitan ese ID para autoría.
 */
const ROUTE_BY_ROLE = {
  Developer: '/developer/dashboard',
  Admin: '/admin/dashboard',
  Usuario: '/employee/dashboard',
  Provider: '/provider/dashboard',
};

const USER_COLUMNS =
  `id, full_name, email, workos_user_id, role, status, company_id, onboarding_completed, ${USER_POSITION_COLUMNS}, `
  + 'companies!users_company_id_fkey (name, workos_organization_id, status, admins_train)';

export async function findLmsUser(auth, db = supabase) {
  // Primero por el enlace explícito; el correo es el respaldo para las
  // cuentas creadas antes de entrar por WorkOS.
  const byLink = await db
    .from('users')
    .select(USER_COLUMNS)
    .eq('workos_user_id', auth.userId)
    .maybeSingle();

  if (byLink.data) return withPositionNames(byLink.data);

  if (!auth.user?.email) return null;
  // Enlazar una cuenta de WorkOS con la fila del LMS por correo solo es seguro si WorkOS verificó ese correo.
  // Si no consta (sesiones abiertas antes de este dato) se deja pasar; solo se rechaza el caso explícito `false`.
  if (auth.user.emailVerified === false) return null;

  const byEmail = await db
    .from('users')
    .select(USER_COLUMNS)
    .ilike('email', escapeLike(auth.user.email))
    .maybeSingle();

  if (byEmail.data?.workos_user_id && byEmail.data.workos_user_id !== auth.userId) return null;
  return withPositionNames(byEmail.data) ?? null;
}

// Membresía interna de Clarity: `{ role }` (slug en WorkOS: 'admin' | 'member') o `null` si no es del equipo.
// Cacheada 30 s por persona: se consulta en cada petición (a veces dos o más), y sin caché una sola persona agota
// el tope de WorkOS. Si WorkOS falla NO se cachea (lanza dentro del fetcher): un 429 pasajero no puede dejar a un
// Developer resuelto como otro rol durante medio minuto.
const teamMembershipCache = createTtlCache(async (userId) => {
  const memberships = await getWorkosClient().userManagement.listOrganizationMemberships({
    userId,
    organizationId: getClarityOrganizationId(),
    statuses: ['active'],
  });
  const membership = memberships.data[0];
  return membership ? { role: membership.role?.slug ?? null } : null;
}, 30_000);

export function invalidateClarityTeamMembership(userId) {
  if (userId) teamMembershipCache.invalidate(userId);
  else teamMembershipCache.invalidateAll();
}

export async function clarityTeamMembership(userId) {
  try {
    return await teamMembershipCache.get(userId);
  } catch (error) {
    console.error('[identity] No se pudo consultar la membresía interna:', error.message);
    return null;
  }
}

export async function isClarityTeamMember(userId) {
  return Boolean(await clarityTeamMembership(userId));
}

/** Crea la fila de quien entra sin invitación de empresa: el equipo interno (Developer) o un proveedor (Provider). */
export async function ensureLmsUser(auth, role, db = supabase, findUser = findLmsUser) {
  if (!auth.userId || !auth.user?.email) return null;
  const fullName = [auth.user.firstName, auth.user.lastName].filter(Boolean).join(' ').trim() || auth.user.email;
  const { data, error } = await db.from('users').insert({
    email: auth.user.email,
    workos_user_id: auth.userId,
    full_name: fullName,
    role,
    status: 'active',
    onboarding_completed: true,
  }).select(USER_COLUMNS).single();
  if (!error) return withPositionNames(data);
  // Dos requests de la misma sesión pueden intentar el primer alta a la vez.
  if (error.code === '23505') return findUser(auth);
  throw error;
}

/**
 * Cachea, por 60s, si la membresía de una persona en su empresa sigue activa
 * y si esa empresa sigue activa. Sin esto, cada request autenticado (esto lo
 * consulta `requireAuth`, no solo `/me`) dispararía una llamada a WorkOS más
 * una lectura a Supabase. Mismo tradeoff que ya usa `requireAdmin.js` para la
 * membresía interna.
 */
const ACCOUNT_STATUS_TTL_MS = 60_000;
const accountStatusCache = new Map();

export function invalidateAccountStatus(userId) {
  if (userId) accountStatusCache.delete(userId);
  else accountStatusCache.clear();
}

/**
 * Determina si a esta cuenta hay que bloquearla del todo: suspendieron su
 * acceso a su empresa (ver membershipService.deactivateMembership) o la
 * empresa entera quedó inactiva (ver companyAdminService.setCompanyStatus).
 * Antes ninguna de las dos cosas se verificaba al resolver la identidad — la
 * sesión de WorkOS seguía siendo válida y la persona podía seguir usando
 * todo con normalidad.
 *
 * Solo aplica a sesiones de WorkOS de alguien con una empresa asociada — el
 * equipo interno de Clarity (Developer) se controla aparte, con su propia
 * membresía activa en la Organization interna (ver requireAdmin.js).
 */
async function resolveAccountStatus(auth, lmsUser) {
  const organizationId = lmsUser?.companies?.workos_organization_id;
  if (auth.kind !== 'workos' || !organizationId) return 'active';

  const cached = accountStatusCache.get(auth.userId);
  if (cached && Date.now() - cached.at < ACCOUNT_STATUS_TTL_MS) {
    return cached.status;
  }

  let status = 'active';
  try {
    const memberships = await getWorkosClient().userManagement.listOrganizationMemberships({
      userId: auth.userId,
      organizationId,
      limit: 1,
    });
    const membership = memberships.data[0];
    if (!membership || membership.status !== 'active') {
      status = 'suspended';
    } else {
      const { data: companyRow } = await supabase
        .from('companies')
        .select('status')
        .eq('workos_organization_id', organizationId)
        .maybeSingle();
      if (companyRow?.status === 'inactive') status = 'company_inactive';
    }
  } catch (error) {
    // Falla de red/WorkOS puntual: no bloquear a todo el mundo por un error
    // transitorio, se vuelve a verificar en la próxima request.
    console.error('[identity] No se pudo verificar el estado de la cuenta:', error.message);
    return 'active';
  }

  accountStatusCache.set(auth.userId, { status, at: Date.now() });
  return status;
}

/**
 * Si la cuenta quedó en `mismatch` (ver POST /onboarding/cargo), vuelve a
 * comparar contra el dato ACTUAL de la empresa en vez de confiar en el
 * resultado guardado la última vez. Antes, la única forma de salir de
 * `mismatch` era que la persona volviera a `/cargo-conflict` y reenviara su
 * cargo a mano — si quien se había equivocado era la EMPRESA (admin
 * registró mal el cargo al invitar) y lo corregía, nada se enteraba: la
 * persona seguía bloqueada indefinidamente aunque el dato ya estuviera bien.
 *
 * Con esto, apenas el dato que compite (el que puso la empresa o el que
 * eligió la persona) queda igual al otro, el desbloqueo es automático: el
 * siguiente request ya resuelve `cargoStatus: 'confirmed'` sin que nadie
 * tenga que tocar nada del lado de la persona.
 */
async function reconcileCargoStatus(lmsUser) {
  if (lmsUser?.cargo_status !== 'mismatch') return lmsUser;

  const selectedId = lmsUser.selected_position_id;
  if (!lmsUser.company_id || !lmsUser.email || !selectedId) return lmsUser;

  const { data } = await supabase
    .from('company_roster')
    .select('position_id')
    .eq('company_id', lmsUser.company_id)
    .ilike('email', escapeLike(lmsUser.email))
    .maybeSingle();

  // Todavía distinto (o la empresa borró su registro, nada que conciliar).
  if (!data?.position_id || data.position_id !== selectedId) return lmsUser;

  const { error } = await supabase.from('users').update({ position_id: selectedId, position_status: 'confirmed' }).eq('id', lmsUser.id);
  if (error) {
    console.error('[identity] No se pudo reconciliar el cargo:', error);
    return lmsUser;
  }

  // Ya quedó confirmado: es el momento de entregarle su examen (si hay banco; si no, cuando esté listo).
  assignInBackground('cargo_reconciled', (assignment) => assignment.handleCargoChange(lmsUser.id));
  return { ...lmsUser, position_id: selectedId, position_status: 'confirmed', cargo: lmsUser.employee_selected_cargo, cargo_status: 'confirmed' };
}

/**
 * Rol con el que entra la sesión. Developer sale SOLO de la membresía interna: `users.role` es una copia, y a quien se
 * retira del equipo le queda esa fila.
 */
export function resolveRole({ isTeam, provider, workosRole, lmsUser }) {
  if (isTeam) return 'Developer';
  // Rol `provider_*` en el token Y organización registrada. Si tiene el rol pero la organización no está registrada,
  // `provider` es null y cae a los casos de abajo.
  if (provider) return 'Provider';
  if (workosRole === 'admin') return 'Admin';
  // Con rol de WorkOS que no es admin manda WorkOS: sin esto, a quien le quitaron el admin allá seguiría entrando como
  // Admin por lo que diga public.users.role.
  if (workosRole && lmsUser) return 'Usuario';
  return lmsUser?.role && lmsUser.role !== 'Developer' ? lmsUser.role : null;
}

export async function resolveLmsIdentity(auth) {
  let [lmsUser, teamMembership, provider, tableAccess] = await Promise.all([
    findLmsUser(auth),
    // Una sesión heredada no tiene usuario de WorkOS al que consultarle
    // membresías: su rol sale exclusivamente de public.users.
    auth.kind === 'workos' ? clarityTeamMembership(auth.userId) : Promise.resolve(null),
    resolveProviderContext(auth),
    resolveProviderTableAccess(auth),
  ]);
  lmsUser = await reconcileCargoStatus(lmsUser);
  const isTeam = Boolean(teamMembership);

  if (!lmsUser && (isTeam || provider)) lmsUser = await ensureLmsUser(auth, isTeam ? 'Developer' : 'Provider');

  const role = resolveRole({ isTeam, provider, workosRole: auth.workosRole, lmsUser });
  if (!role) return null;

  // users.role es solo una copia: si quedó desfasada de WorkOS, se corrige al iniciar sesión.
  if (lmsUser && lmsUser.role !== role) {
    supabase.from('users').update({ role }).eq('id', lmsUser.id).then(({ error }) => {
      if (error) console.error('[identity] No se pudo sincronizar el rol:', error.message);
    });
  }

  // El equipo interno de Clarity no se bloquea por esto — su acceso lo
  // controla la membresía en la Organization interna (requireAdmin.js).
  let accountStatus;
  if (isTeam) accountStatus = 'active';
  else if (provider) accountStatus = provider.providerStatus === 'active' ? 'active' : 'company_inactive';
  else accountStatus = await resolveAccountStatus(auth, lmsUser);

  const fullName =
    lmsUser?.full_name ||
    [auth.user?.firstName, auth.user?.lastName].filter(Boolean).join(' ').trim() ||
    auth.user?.email ||
    'Usuario';

  return {
    id: lmsUser?.id ?? null,
    workosUserId: auth.userId ?? null,
    sessionKind: auth.kind,
    email: lmsUser?.email ?? auth.user?.email ?? null,
    full_name: fullName,
    name: fullName,
    firstName: auth.user?.firstName || fullName.split(/\s+/)[0],
    role,
    accountStatus,
    status: lmsUser?.status ?? 'active',
    company_id: lmsUser?.company_id ?? null,
    company: lmsUser?.companies?.name ?? null,
    companyOrganizationId: lmsUser?.companies?.workos_organization_id ?? null,
    cargo: lmsUser?.cargo ?? null,
    cargoStatus: lmsUser?.cargo_status ?? 'confirmed',
    employeeSelectedCargo: lmsUser?.employee_selected_cargo ?? null,
    avatar: auth.user?.profilePictureUrl ?? null,
    // `false` significa que esta persona todavía no existe en public.users:
    // entró por WorkOS pero nadie la dio de alta en el LMS.
    linkedToLms: Boolean(lmsUser),
    isClarityTeam: isTeam,
    // 'admin' | 'member' | null. El 'member' no puede ejecutar acciones destructivas (ver requireClarityAdmin).
    clarityRole: teamMembership?.role ?? null,
    // Solo para `Provider`: a qué corporación pertenece y su nivel dentro de
    // ella ('owner' jefe | 'instructor' profesor).
    providerId: provider?.providerId ?? null,
    providerName: provider?.providerName ?? null,
    providerRole: provider?.providerRole ?? null,
    // Para quien tiene OTRO rol principal (Admin, Usuario, Developer) y además
    // es jefe/profesor de un proveedor: no cambia su rol, solo habilita la
    // entrada "Panel de proveedor" (mismo patrón que `adminsTrain`).
    providerAccess:
      role !== 'Provider' && tableAccess
        ? { providerId: tableAccess.providerId, providerName: tableAccess.providerName, providerRole: tableAccess.providerRole }
        : null,
    route: ROUTE_BY_ROLE[role] ?? ROUTE_BY_ROLE.Usuario,
    // `true` de más (cuenta sin fila propia, p.ej. legacy-developer) no
    // fuerza el onboarding — solo lo pide una cuenta que explícitamente
    // quedó en `false` al crearse (ver linkLmsUser).
    onboardingCompleted: lmsUser?.onboarding_completed ?? true,
    // Solo para administradores: habilita su acceso a la vista de empleado.
    adminsTrain: role === 'Admin' && Boolean(lmsUser?.companies?.admins_train),
    // Solo el responsable (Admin) de una empresa debe completar el
    // cuestionario de contexto; para el resto es siempre `true`.
    companyContextCompleted:
      role === 'Admin' && lmsUser?.companies?.workos_organization_id
        ? await isCompanyContextCompleted(lmsUser.companies.workos_organization_id)
        : true,
  };
}

export { ROUTE_BY_ROLE };
