import express from 'express';

import { getAuthEnv } from '../config/env.js';
import { ensureWorkosUser, getCachedOrganizations, getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { attachAuth } from '../middleware/requireAuth.js';
import { consumeOAuthNonce, createOAuthState, isInvitationToken, parseOAuthState, sanitizeReturnTo } from '../middleware/oauthState.js';
import { destroySession, saveWorkosSession } from '../middleware/session.js';
import { acceptInvitation, fetchInvitation } from '../services/invitationAcceptanceService.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// Inicio de sesión con Google (WorkOS), invitaciones y cierre de sesión. La identidad y el
// onboarding están en onboardingRoutes.js.
const router = express.Router();

/**
 * Login propio contra WorkOS (no la pantalla hospedada de AuthKit).
 *
 * Manda al usuario a Google vía WorkOS. El `state` viaja de vuelta al
 * callback: acá se usa para recordar a dónde quería ir antes de que lo
 * mandáramos a loguearse.
 *
 * `prompt: 'select_account'` fuerza el selector de cuenta de Google en vez
 * de reautenticar en silencio con la última cuenta usada en ese navegador —
 * sin esto, con una sola cuenta logueada en Google, "Continuar con Google"
 * ni siquiera pregunta y entra directo con esa, lo cual es un problema real
 * en una máquina compartida entre varias cuentas de prueba.
 */
router.get('/login', asyncRoute(async (req, res) => {
  const env = getAuthEnv();
  const authorizationUrl = getWorkosClient().userManagement.getAuthorizationUrl({
    provider: 'GoogleOAuth',
    clientId: env.WORKOS_CLIENT_ID,
    redirectUri: env.WORKOS_REDIRECT_URI,
    prompt: 'select_account',
    state: await createOAuthState(req, res, sanitizeReturnTo(req.query.returnTo) ?? ''),
  });
  res.redirect(authorizationUrl);
}));

/**
 * Vuelta de Google (vía WorkOS). Intercambia el código por una sesión y
 * reescribe la cookie sellada del LMS.
 *
 * El caso `organization_selection_required` no es un error: pasa cuando una
 * misma cuenta de Google pertenece a más de una Organization (por ejemplo,
 * alguien que es del equipo interno y además empleado de una empresa
 * cliente). WorkOS pide explícitamente que se elija una para poder emitir el
 * token. Está portado de ClarityAuth/app/callback/route.ts, donde ya se
 * había topado con esto en la práctica.
 */
router.get('/callback', asyncRoute(async (req, res) => {
  const env = getAuthEnv();
  const { code, error: oauthError, state } = req.query;
  const { nonce, returnTo, invitationToken } = parseOAuthState(state);

  const back = (params) => {
    const url = new URL(`${env.APP_URL}${invitationToken ? '/accept-invite' : '/login'}`);
    if (invitationToken) url.searchParams.set('token', invitationToken);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    res.redirect(url.toString());
  };

  if (oauthError || !code) {
    console.error('[auth] Error de OAuth al volver de Google:', oauthError);
    // `access_denied` es la persona cancelando en la pantalla de consentimiento
    // de Google — no es una falla del sistema, así que no tiene sentido
    // mostrarle "no pudimos iniciar tu sesión" como si algo se hubiera roto.
    if (oauthError === 'access_denied') {
      return back({ error: 'cancelled' });
    }
    return back({ error: 'oauth_failed' });
  }

  // Solo se sigue si el state lo generó este mismo navegador al iniciar el login.
  if (!(await consumeOAuthNonce(req, res, nonce))) {
    console.error('[auth] El state de OAuth no coincide con el de la sesión; se descarta el retorno.');
    return back({ error: 'oauth_failed' });
  }

  let invitation = null;
  if (invitationToken) {
    invitation = await fetchInvitation(invitationToken);
    if (!invitation || invitation.status !== 'pending' || new Date(invitation.expires_at) < new Date()) {
      return back({ error: 'membership_failed' });
    }
  }

  // Organización "más probable" para resolver la ambigüedad de abajo: la
  // interna si es un login normal, o la de la invitación si es una aceptación.
  const likelyOrganizationId = invitation ? invitation.workos_organization_id : getClarityOrganizationId();

  const workos = getWorkosClient();
  let authResponse;

  try {
    authResponse = await workos.userManagement.authenticateWithCode({
      code,
      clientId: env.WORKOS_CLIENT_ID,
    });
  } catch (error) {
    // No es un error real: pasa cuando una misma cuenta de Google pertenece
    // a más de una Organization (por ejemplo, del equipo interno y además
    // empleado de una empresa cliente) y WorkOS pide elegir una para poder
    // emitir el token.
    if (error?.code === 'organization_selection_required' && error.pendingAuthenticationToken) {
      try {
        authResponse = await workos.userManagement.authenticateWithOrganizationSelection({
          pendingAuthenticationToken: error.pendingAuthenticationToken,
          organizationId: likelyOrganizationId,
          clientId: env.WORKOS_CLIENT_ID,
        });
      } catch (selectionError) {
        console.error('[auth] Falló la selección de organización:', selectionError.message);
        return back({ error: 'oauth_failed' });
      }
    } else if (error?.name === 'OauthException' && error.error === 'sign_up_not_allowed') {
      // WorkOS deja este código bien identificado (`error.error`, no un texto
      // libre en `.message`) para el caso puntual de "esta cuenta de Google
      // nunca fue invitada" — AuthKit tiene el alta libre desactivada, así
      // que solo entra alguien que ya exista como User en WorkOS (invitado
      // antes, ver ensureWorkosUser/inviteUser). Antes esto cascaba al mismo
      // "oauth_failed" genérico que un error de red, dejando a la persona sin
      // ninguna pista de que el problema era, en realidad, que no tenía acceso.
      console.error('[auth] Google rechazado: la cuenta no tiene invitación (sign_up_not_allowed).');
      return back({ error: 'not_invited' });
    } else {
      console.error('[auth] Falló el intercambio del código de Google:', error.message);
      return back({ error: 'oauth_failed' });
    }
  }

  if (!invitation) {
    try {
      await saveWorkosSession(req, res, authResponse);
    } catch (error) {
      console.error('[auth] No se pudo guardar la sesión:', error.message);
      return back({ error: 'session_failed' });
    }
    // El front resuelve a qué dashboard ir consultando /api/auth/me, para
    // que el mapeo de roles viva en un solo lugar y no duplicado acá.
    return back({ sso: 'ok', ...(returnTo ? { returnTo } : {}) });
  }

  return acceptInvitation(req, res, invitation, authResponse.user);
}));

/**
 * Info pública de una invitación pendiente, para la pantalla `/accept-invite`
 * (puerto de ClarityAuth/app/accept-invite/page.tsx). Devuelve también la URL
 * de autorización de Google ya armada, con el token como `state`, para que
 * el callback de arriba sepa que se trata de aceptar una invitación y no un
 * login normal.
 */
router.get('/accept-invite/:token', asyncRoute(async (req, res) => {
  const { token } = req.params;
  if (!isInvitationToken(token)) return res.json({ status: 'not_found' });

  const invitation = await fetchInvitation(token);

  if (!invitation) {
    return res.json({ status: 'not_found' });
  }
  if (invitation.status === 'accepted') {
    return res.json({ status: 'accepted' });
  }
  if (invitation.status === 'revoked') {
    return res.json({ status: 'revoked' });
  }
  if (invitation.status === 'expired' || new Date(invitation.expires_at) < new Date()) {
    return res.json({ status: 'expired' });
  }

  const organizations = await getCachedOrganizations();
  const company = organizations.find((org) => org.id === invitation.workos_organization_id);

  // Recién acá, cuando la persona de verdad abrió su invitación — no al
  // crearla — se le da de alta el User en WorkOS (ver la nota en
  // ensureWorkosUser). Invitar a alguien que nunca abre el correo ya no deja
  // un usuario huérfano en WorkOS por una invitación que nadie miró.
  try {
    await ensureWorkosUser(invitation.email, invitation.name);
  } catch (error) {
    console.error('[auth] No se pudo dar de alta el usuario en WorkOS al abrir la invitación:', error);
    return res.status(500).json({ status: 'not_found' });
  }

  const env = getAuthEnv();
  const authorizationUrl = getWorkosClient().userManagement.getAuthorizationUrl({
    provider: 'GoogleOAuth',
    clientId: env.WORKOS_CLIENT_ID,
    redirectUri: env.WORKOS_REDIRECT_URI,
    // Igual que en /login: sin esto, si ya hay una sesión de Google activa en
    // el navegador, "Continuar con Google" entra directo con esa cuenta —
    // que puede no ser la que se invitó, y termina en "email_mismatch" sin
    // que la persona entienda por qué.
    prompt: 'select_account',
    state: await createOAuthState(req, res, token),
  });

  res.json({
    status: 'pending',
    email: invitation.email,
    companyName: company?.name ?? null,
    authorizationUrl,
  });
}));

/**
 * Cierra la sesión local.
 *
 * Antes también devolvía la URL de logout hospedada por WorkOS y el
 * frontend navegaba ahí, pensado para matar la sesión de Google/WorkOS y
 * que el siguiente "Continuar con Google" no reautenticara en silencio. En
 * la práctica esa página mostraba un error de WorkOS bastante seguido (el
 * `session_id` guardado en la cookie ya inválido, el `return_to` sin
 * whitelist, etc.), dejando a la persona clavada en una pantalla de error
 * ajena en vez de en `/login`. Se resuelve el problema real (que reentre
 * con la última cuenta) del lado del login, no del logout: `GET /login` ya
 * manda `prompt: 'select_account'`, así que fuerza el selector de cuenta de
 * Google sin importar qué sesión haya quedado viva.
 */
// `attachAuth` y no `requireAuth`: una cuenta suspendida o de empresa inactiva tiene sesión válida pero `requireAuth` le
// responde 403, y entonces no podría cerrarla ni entrar con otra cuenta. Cerrar sesión debe funcionar siempre (y sin sesión también).
router.post('/logout', attachAuth, asyncRoute(async (req, res) => {
  // Revoca la sesión en WorkOS para que una cookie copiada deje de servir. Es
  // una llamada a la API (no la página de logout de arriba) y no bloquea: si
  // falla, igual se cierra la sesión local.
  if (req.auth?.sessionId) {
    try {
      await getWorkosClient().userManagement.revokeSession({ sessionId: req.auth.sessionId });
    } catch (error) {
      console.error('[auth] No se pudo revocar la sesión en WorkOS:', error.message);
    }
  }
  await destroySession(req, res);
  res.json({ success: true });
}));

export default router;
