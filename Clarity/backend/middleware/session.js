import { getIronSession } from 'iron-session';
import { createRemoteJWKSet, jwtVerify } from 'jose';

import { getAuthEnv } from '../config/env.js';
import { getWorkosClient } from '../config/workos.js';

/**
 * Sesión propia del LMS.
 *
 * Reemplaza a `localStorage.clarity_user`, que no era una sesión: era un
 * objeto que el navegador se auto-asignaba y que el backend nunca verificaba.
 * Acá la cookie es httpOnly (el JS de la página no la puede leer) y va
 * sellada con AES-GCM por iron-session, así que el cliente no puede
 * fabricarla ni modificarla.
 *
 * Lo único que guarda son los tokens que emite WorkOS más una copia mínima
 * del usuario para no tener que pedirlo en cada request. La autoridad sigue
 * siendo WorkOS: el access token se verifica criptográficamente contra su
 * JWKS en cada request (ver `resolveSession`), nunca se confía en el
 * contenido de la cookie por el solo hecho de venir sellada.
 */
const COOKIE_NAME = 'clarity_session';

function getSessionOptions() {
  const env = getAuthEnv();
  return {
    password: env.WORKOS_COOKIE_PASSWORD,
    cookieName: COOKIE_NAME,
    cookieOptions: {
      httpOnly: true,
      // En desarrollo el front es http://localhost:5173, así que `secure`
      // impediría que el navegador mandara la cookie. En producción es
      // obligatorio: sin esto viaja en claro.
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 días
    },
  };
}

export function getSession(req, res) {
  return getIronSession(req, res, getSessionOptions());
}

/** Guarda en la sesión el resultado de una autenticación de WorkOS. */
export async function saveWorkosSession(req, res, authResponse) {
  const session = await getSession(req, res);
  session.accessToken = authResponse.accessToken;
  session.refreshToken = authResponse.refreshToken;
  session.user = {
    id: authResponse.user.id,
    email: authResponse.user.email,
    firstName: authResponse.user.firstName ?? null,
    lastName: authResponse.user.lastName ?? null,
    profilePictureUrl: authResponse.user.profilePictureUrl ?? null,
    // Si WorkOS verificó el correo (Google lo trae verificado). Se usa para no enlazar por correo a una cuenta sin verificar.
    emailVerified: authResponse.user.emailVerified ?? null,
  };
  session.organizationId = authResponse.organizationId ?? null;
  await session.save();
  return session;
}

export async function destroySession(req, res) {
  const session = await getSession(req, res);
  session.destroy();
}

/**
 * JWKS remoto de WorkOS, cacheado por `jose` (refresca las llaves solo.
 * cuando aparece un `kid` desconocido). Se crea una vez por proceso.
 */
let jwks;
function getJwks() {
  if (!jwks) {
    const env = getAuthEnv();
    jwks = createRemoteJWKSet(
      new URL(getWorkosClient().userManagement.getJwksUrl(env.WORKOS_CLIENT_ID))
    );
  }
  return jwks;
}

/**
 * Devuelve la identidad del request, o `null` si no hay sesión válida.
 *
 * Verifica la firma del access token contra el JWKS de WorkOS. Si expiró,
 * intenta renovarlo con el refresh token y reescribe la cookie — así una
 * pestaña abierta mucho rato no obliga a volver a loguearse.
 *
 * Cualquier fallo devuelve `null` en vez de lanzar: para el llamador, "token
 * inválido", "token vencido sin refresh" y "sin cookie" son el mismo caso.
 */
export async function resolveSession(req, res) {
  const session = await getSession(req, res);

  if (!session.accessToken) return null;

  try {
    const { payload } = await jwtVerify(session.accessToken, getJwks());
    return buildAuth(session, payload);
  } catch (error) {
    // `ERR_JWT_EXPIRED` es el único caso recuperable. Una firma inválida o un
    // token manipulado no se reintentan: se cierra la sesión.
    if (error?.code !== 'ERR_JWT_EXPIRED' || !session.refreshToken) {
      session.destroy();
      return null;
    }
  }

  try {
    const env = getAuthEnv();
    const refreshed = await getWorkosClient().userManagement.authenticateWithRefreshToken({
      clientId: env.WORKOS_CLIENT_ID,
      refreshToken: session.refreshToken,
      organizationId: session.organizationId ?? undefined,
    });
    await saveWorkosSession(req, res, refreshed);
    const { payload } = await jwtVerify(refreshed.accessToken, getJwks());
    const updated = await getSession(req, res);
    return buildAuth(updated, payload);
  } catch (error) {
    console.error('[auth] No se pudo renovar la sesión:', error.message);
    session.destroy();
    return null;
  }
}

function buildAuth(session, payload) {
  return {
    kind: 'workos',
    userId: payload.sub,
    sessionId: payload.sid ?? null,
    // El `org_id` del token es la organización con la que se autenticó esta
    // sesión; `session.organizationId` es la que se eligió al loguear. El
    // token manda, porque es el que WorkOS firmó.
    organizationId: payload.org_id ?? session.organizationId ?? null,
    workosRole: payload.role ?? null,
    permissions: payload.permissions ?? [],
    user: session.user,
  };
}
