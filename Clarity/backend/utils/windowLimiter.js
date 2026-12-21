/**
 * Tope por ventana de tiempo en memoria, para entornos sin Express (funciones de Vercel). Cada instancia de la función
 * lleva su propia cuenta y se reinicia cuando la plataforma la recicla: frena el abuso desde una misma IP contra una
 * instancia caliente, no es una garantía global (eso lo da el tope total contra la base, ver accessRequestService).
 */
export function createWindowLimiter({ limit, windowMs, now = Date.now, maxKeys = 10_000 }) {
  const hits = new Map();

  function recent(key) {
    const since = now() - windowMs;
    const list = (hits.get(key) ?? []).filter((time) => time > since);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  }

  return {
    /** Segundos que faltan para poder volver a enviar, o 0 si todavía hay cupo. */
    retryAfter(key) {
      const list = recent(key);
      if (list.length < limit) return 0;
      return Math.max(1, Math.ceil((list[0] + windowMs - now()) / 1000));
    },
    /** Anota un envío aceptado. */
    hit(key) {
      if (!hits.has(key) && hits.size >= maxKeys) hits.delete(hits.keys().next().value);
      hits.set(key, [...recent(key), now()]);
    },
  };
}
