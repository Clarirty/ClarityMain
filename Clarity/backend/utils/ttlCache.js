/**
 * Caché en memoria con vencimiento, con una entrada por clave.
 *
 * Puerto del patrón `unstable_cache` de Next.js que usa ClarityAuth
 * (lib/workos.ts, actions/invitations.ts) — acá no existe ese mecanismo, así
 * que se reimplementa a mano. Vive en memoria del proceso: con más de una
 * instancia de Express cada una tiene su propia copia, lo cual es correcto
 * (son cachés independientes con el mismo TTL), no un problema de coherencia.
 *
 * `invalidate(key)` fuerza a pedir de nuevo en el próximo `get()` — se llama
 * después de una escritura que el usuario necesita ver reflejada de
 * inmediato (por ejemplo, crear una empresa).
 */
export function createTtlCache(fetcher, ttlMs) {
  const entries = new Map();

  async function get(key = '__default__') {
    const cached = entries.get(key);
    if (cached && Date.now() - cached.at < ttlMs) {
      return cached.value;
    }

    const value = await fetcher(key);
    entries.set(key, { value, at: Date.now() });
    return value;
  }

  function invalidate(key = '__default__') {
    entries.delete(key);
  }

  function invalidateAll() {
    entries.clear();
  }

  return { get, invalidate, invalidateAll };
}
