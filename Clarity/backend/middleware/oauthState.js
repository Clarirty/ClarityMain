import crypto from 'crypto';

import { getSession } from './session.js';

/**
 * Protección del inicio de sesión con Google contra login-CSRF: al empezar se
 * guarda un nonce en la sesión sellada del navegador y se manda dentro del
 * `state`; al volver, solo se acepta un `state` cuyo nonce coincida. Sin esto,
 * alguien podría hacer que el navegador de otra persona termine el login con
 * un código de Google que le pertenece al atacante.
 *
 * Formato del state: `<nonce>.<carga>`, donde la carga es una ruta interna
 * (a dónde volver tras el login) o el token de una invitación.
 */

// Solo rutas internas: empiezan con una sola "/" y no llevan "\" ni esquema.
const RETURN_TO_PATTERN = /^\/(?!\/)[\w\-./?=&%]{0,199}$/;
const INVITATION_TOKEN_PATTERN = /^[\w-]{16,128}$/;

export const sanitizeReturnTo = (value) => (typeof value === 'string' && RETURN_TO_PATTERN.test(value) ? value : null);

export const isInvitationToken = (value) => typeof value === 'string' && INVITATION_TOKEN_PATTERN.test(value);

/** Crea el nonce, lo deja en la sesión del navegador y devuelve el `state` listo para Google. */
export async function createOAuthState(req, res, payload = '') {
  const session = await getSession(req, res);
  const nonce = crypto.randomBytes(24).toString('base64url');
  session.oauthNonce = nonce;
  await session.save();
  return `${nonce}.${payload}`;
}

/**
 * Separa el `state` que vuelve de Google. No verifica nada: sirve para saber
 * a dónde redirigir, y la carga ya viene validada (ruta interna o token con forma de token).
 */
export function parseOAuthState(state) {
  const separator = typeof state === 'string' ? state.indexOf('.') : -1;
  if (separator <= 0) return { nonce: null, returnTo: null, invitationToken: null };

  const nonce = state.slice(0, separator);
  const payload = state.slice(separator + 1);
  return {
    nonce,
    returnTo: sanitizeReturnTo(payload),
    invitationToken: isInvitationToken(payload) ? payload : null,
  };
}

/** Comprueba el nonce contra la sesión y lo consume: cada state sirve una sola vez. */
export async function consumeOAuthNonce(req, res, nonce) {
  const session = await getSession(req, res);
  const expected = session.oauthNonce;
  if (expected === undefined) return false;

  delete session.oauthNonce;
  await session.save();

  if (typeof nonce !== 'string') return false;
  const received = Buffer.from(nonce);
  const stored = Buffer.from(expected);
  return received.length === stored.length && crypto.timingSafeEqual(received, stored);
}
