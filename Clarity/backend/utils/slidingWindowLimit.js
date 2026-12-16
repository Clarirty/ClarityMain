/**
 * Tope de `limit` usos por clave en una ventana de `windowMs`, en memoria. Las claves sin usos dentro de la
 * ventana se barren en cada consulta: sin eso el mapa crecería con cada clave distinta (por ejemplo, cada correo).
 * Vive en el proceso: con varias instancias, cada una cuenta aparte.
 */
export function createSlidingLimit(limit, windowMs, now = Date.now) {
  const hitsByKey = new Map();

  function sweep(at) {
    for (const [key, hits] of hitsByKey) {
      if (at - hits.at(-1) >= windowMs) hitsByKey.delete(key);
    }
  }

  return {
    allow(key) {
      const at = now();
      sweep(at);
      const hits = (hitsByKey.get(key) ?? []).filter(time => at - time < windowMs);
      if (hits.length >= limit) {
        hitsByKey.set(key, hits);
        return false;
      }
      hits.push(at);
      hitsByKey.set(key, hits);
      return true;
    },
    size: () => hitsByKey.size,
  };
}
