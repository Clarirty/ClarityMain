/**
 * Decodifica el claim "role" de una clave JWT legacy de Supabase (anon/service_role).
 * Las claves nuevas (`sb_secret_`, `sb_publishable_`) no son JWT y devuelven null.
 */
export function getSupabaseJwtRole(jwt) {
  const payloadPart = jwt.split('.')[1];
  if (!payloadPart) return null;
  try {
    return JSON.parse(Buffer.from(payloadPart, 'base64').toString('utf8')).role || null;
  } catch {
    return null;
  }
}

/**
 * Comprueba la clave que usa el backend. Es la "clave de servicio": se salta RLS, y desde el 0013
 * es la única que puede leer o escribir las tablas, así que el backend no debe arrancar sin ella.
 *
 * @param {{ serviceKey?: string, anonKey?: string }} keys
 * @returns {{ fatal: string | null, warning: string | null }}
 */
export function checkSupabaseKey({ serviceKey, anonKey }) {
  if (!serviceKey) {
    return {
      fatal: anonKey
        ? 'Falta SUPABASE_SERVICE_ROLE_KEY y solo hay SUPABASE_ANON_KEY. El backend no usa la clave pública: define la clave de servicio (secret) en Clarity/.env.'
        : 'Falta SUPABASE_SERVICE_ROLE_KEY en Clarity/.env.',
      warning: null,
    };
  }
  const role = getSupabaseJwtRole(serviceKey);
  if (role === 'anon') {
    return {
      fatal:
        'SUPABASE_SERVICE_ROLE_KEY contiene en realidad una ANON KEY (el JWT decodifica a role="anon"). ' +
        'Ve a Supabase → Project Settings → API, copia la clave "service_role" (secret) y reemplaza el valor en Clarity/.env.',
      warning: null,
    };
  }
  if (role && role !== 'service_role') {
    return { fatal: null, warning: `SUPABASE_SERVICE_ROLE_KEY decodifica a role="${role}", se esperaba "service_role".` };
  }
  return { fatal: null, warning: null };
}
