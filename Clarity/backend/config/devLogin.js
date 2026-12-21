/**
 * Login de desarrollo: entra como uno de los usuarios `[QA]` sin pasar por Google.
 *
 * Solo existe si TODAS las condiciones se cumplen a la vez; con que falte una, la ruta
 * ni siquiera se registra (404) y en `devLoginBlockers` queda el motivo:
 *   - NODE_ENV === 'development' (nunca en producción, ni en pruebas ni en Vercel).
 *   - ALLOW_DEV_LOGIN === 'true' (hay que pedirlo a propósito).
 *   - SUPABASE_URL apunta exactamente a DEV_SUPABASE_HOST: una copia de la base de producción no sirve.
 *   - La clave de WorkOS es de pruebas (`sk_test_`).
 *   - Existe DEV_LOGIN_PASSWORD (la contraseña compartida de los usuarios `[QA]`).
 */
export const DEV_LOGIN_EMAIL_DOMAIN = '@clarity-dev.test';

export function devLoginBlockers(env = process.env) {
  const blockers = [];
  if (env.NODE_ENV !== 'development') blockers.push('NODE_ENV no es "development"');
  if (env.VERCEL || env.VERCEL_ENV) blockers.push('corre en Vercel');
  if (env.ALLOW_DEV_LOGIN !== 'true') blockers.push('ALLOW_DEV_LOGIN no es "true"');
  let host = null;
  try { host = new URL(env.SUPABASE_URL ?? '').host; } catch { /* queda null */ }
  if (!env.DEV_SUPABASE_HOST || host !== env.DEV_SUPABASE_HOST) blockers.push('SUPABASE_URL no coincide con DEV_SUPABASE_HOST');
  if (!String(env.WORKOS_API_KEY ?? '').startsWith('sk_test_')) blockers.push('la clave de WorkOS no es de pruebas');
  if (!env.DEV_LOGIN_PASSWORD) blockers.push('falta DEV_LOGIN_PASSWORD');
  return blockers;
}

export const isDevLoginEnabled = (env = process.env) => devLoginBlockers(env).length === 0;
