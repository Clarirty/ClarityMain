import { WorkOS } from '@workos-inc/node';
import { getAuthEnv } from './env.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { listAllWorkos } from '../utils/workosPages.js';
import { listProviderOrganizationIds } from '../services/providerService.js';

/**
 * Cliente de WorkOS para identidad y administración (Users, Organizations,
 * Organization Memberships).
 *
 * WorkOS es la fuente de verdad de identidad: acá nunca se gestionan
 * contraseñas ni sesiones por fuera de lo que devuelve su API. La sesión
 * propia del LMS (cookie sellada) solo transporta los tokens que WorkOS
 * emite — ver middleware/session.js.
 *
 * Una única instancia por proceso.
 */
let client;

export function getWorkosClient() {
  if (!client) {
    const env = getAuthEnv();
    client = new WorkOS(env.WORKOS_API_KEY, { clientId: env.WORKOS_CLIENT_ID });
  }
  return client;
}

/** ID de la Organization interna de WorkOS que representa al equipo de Clarity Learning. */
export function getClarityOrganizationId() {
  return getAuthEnv().WORKOS_CLARITY_ORGANIZATION_ID;
}

/**
 * Lista de Organizations (= empresas cliente), cacheada 60s.
 *
 * Por qué esta sí y las demás listas de WorkOS no: las organizaciones casi
 * no cambian (solo al crear una empresa) y se piden repetidas veces en el
 * mismo request y entre requests. Las membresías e invitaciones, en cambio,
 * cambian todo el tiempo por acciones de este mismo panel — cachearlas
 * arriesga mostrar un acceso revocado como activo, así que se piden siempre
 * en vivo (ver services/workosDataService.js).
 *
 * Se excluye la Organization interna de Clarity (WORKOS_CLARITY_ORGANIZATION_ID):
 * esa representa al equipo admin, no a una empresa cliente. Y las de los
 * proveedores de cursos (clarity_auth.providers): tampoco son empresas
 * clientes, y si no se sacan aparecerían en Empresas y Usuarios.
 *
 * Invalidar con `invalidateOrganizationsCache()` al crear una empresa.
 */
const organizationsCache = createTtlCache(async () => {
  const [organizations, providerOrgIds] = await Promise.all([
    listAllWorkos((options) => getWorkosClient().organizations.listOrganizations(options)),
    listProviderOrganizationIds(),
  ]);
  const clarityOrgId = getClarityOrganizationId();
  const excluded = new Set([clarityOrgId, ...providerOrgIds]);
  return organizations.data.filter((org) => !excluded.has(org.id));
}, 60_000);

export function getCachedOrganizations() {
  return organizationsCache.get();
}

export function invalidateOrganizationsCache() {
  organizationsCache.invalidate();
}

/**
 * Da de alta el correo como User en WorkOS de antemano — se llama al abrir
 * la invitación (`GET /accept-invite/:token`), no al crearla, para no dejar
 * un usuario huérfano en WorkOS por una invitación que nadie llegó a abrir.
 *
 * Este proyecto no usa las Invitations nativas de WorkOS (mandan su propio
 * correo automático, que no se puede desactivar): la invitación es una tabla
 * propia y el correo lo manda Resend. El costo de eso es que, sin este
 * paso, la primera vez que alguien nuevo hace clic en "Continuar con
 * Google", WorkOS lo trata como un auto-registro y lo rechaza con
 * `sign_up_not_allowed` — el entorno no permite crear usuarios así, solo
 * autenticar a los que ya existen. `createUser` no manda ningún correo (a
 * diferencia de "invitar"): solo registra la cuenta para que el login por
 * Google de después cuente como inicio de sesión, no como alta nueva.
 *
 * `fullName`, si se pasa, se manda como `firstName`/`lastName` — WorkOS no
 * lo completa solo con lo que trae Google al loguearse (a diferencia de la
 * foto de perfil, que sí se actualiza), así que un usuario pre-creado sin
 * nombre se queda con `first_name`/`last_name` en null para siempre, y
 * `linkLmsUser` termina usando el correo como nombre de respaldo.
 */
export async function ensureWorkosUser(email, fullName) {
  const [firstName, ...rest] = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const lastName = rest.join(' ') || undefined;

  const workos = getWorkosClient();

  try {
    await workos.userManagement.createUser({ email, emailVerified: true, firstName, lastName });
  } catch (error) {
    // El "ya existe" real no viene en `error.message` (eso solo dice "Could
    // not create user.", genérico) — viene en `error.errors[]`, la lista de
    // validaciones que devuelve la API de WorkOS. Antes se buscaba el texto
    // en el lugar equivocado, así que esto nunca se detectaba y el error se
    // relanzaba siempre — reventando con 500 la pantalla de aceptar
    // invitación para cualquier correo que ya existiera en WorkOS.
    const alreadyExists = Array.isArray(error?.errors) && error.errors.some((e) => e.code === 'email_not_available');
    if (!alreadyExists) throw error;

    // Ya existía — pasa siempre que se re-invita a alguien sin haber borrado
    // del todo su cuenta anterior (ver deleteMembership). Antes acá no se
    // hacía nada más, así que WorkOS se quedaba con el nombre de la
    // invitación vieja para siempre, sin importar qué nombre pusiera esta
    // invitación nueva. Si esta vez sí vino un nombre, se actualiza.
    if (firstName) {
      const existing = await workos.userManagement.listUsers({ email, limit: 1 });
      const existingUser = existing.data[0];
      if (existingUser) {
        await workos.userManagement.updateUser({ userId: existingUser.id, firstName, lastName });
      }
    }
  }
}
