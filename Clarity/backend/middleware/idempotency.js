import { createHash } from 'node:crypto';

const EXPLICIT_KEY_TTL_MS = 10 * 60 * 1000;
const FINGERPRINT_TTL_MS = 2_000;
const MAX_ENTRIES = 1000;
const MAX_STORED_BODY_BYTES = 1024 * 1024;

const hash = (value) => createHash('sha256').update(value).digest('hex');

/**
 * Evita que una misma escritura se aplique dos veces (doble clic, reintento del navegador).
 * Aplica a POST. Una petición idéntica (misma sesión, ruta y cuerpo) que llega mientras la primera
 * sigue en curso, o en los 2 s siguientes, recibe la misma respuesta sin volver a ejecutarse.
 * Si el cliente manda `Idempotency-Key`, la repetición se reconoce hasta 10 minutos.
 * El estado vive en memoria de cada proceso: con varias instancias, los índices únicos de la base
 * son la garantía final.
 *
 * @param {{ now?: () => number }} [options]
 */
export function createIdempotency({ now = Date.now } = {}) {
  const entries = new Map();

  const purge = () => {
    const time = now();
    for (const [key, entry] of entries) {
      if (entry.done && entry.expiresAt <= time) entries.delete(key);
    }
    while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
  };

  const replay = (res, stored) => {
    res.set('Idempotent-Replayed', 'true');
    if (stored.contentType) res.type(stored.contentType);
    res.status(stored.status).send(stored.body);
  };

  return async function idempotency(req, res, next) {
    if (req.method !== 'POST') return next();

    const explicit = req.get('Idempotency-Key');
    const isJson = req.is('application/json');
    if (!explicit && !isJson) return next();

    const identity = hash(req.headers.cookie ?? '');
    const key = explicit
      ? `${identity}|${req.method}|${req.baseUrl}${req.path}|key:${explicit}`
      : `${identity}|${req.method}|${req.baseUrl}${req.path}|body:${hash(JSON.stringify(req.body ?? {}))}`;
    const ttl = explicit ? EXPLICIT_KEY_TTL_MS : FINGERPRINT_TTL_MS;

    purge();
    const existing = entries.get(key);
    if (existing) {
      if (!existing.done) await existing.finished;
      const current = entries.get(key);
      if (current?.done && current.stored && current.expiresAt > now()) return replay(res, current.stored);
      if (current?.done && !current.stored) {
        // La primera terminó sin una respuesta reutilizable (error del servidor o cancelada): se reintenta.
        entries.delete(key);
      } else if (current && current.expiresAt <= now()) {
        entries.delete(key);
      }
    }

    let release;
    const entry = { done: false, stored: null, expiresAt: 0, finished: new Promise((resolve) => { release = resolve; }) };
    entries.set(key, entry);

    const send = res.send.bind(res);
    res.send = (body) => {
      const size = Buffer.isBuffer(body) || typeof body === 'string' ? Buffer.byteLength(body) : 0;
      if (res.statusCode < 500 && size <= MAX_STORED_BODY_BYTES && (typeof body === 'string' || Buffer.isBuffer(body))) {
        entry.stored = { status: res.statusCode, body, contentType: res.get('Content-Type') };
      }
      return send(body);
    };

    const settle = () => {
      if (entry.done) return;
      entry.done = true;
      entry.expiresAt = now() + ttl;
      release();
    };
    res.on('finish', settle);
    res.on('close', settle);
    return next();
  };
}

export const idempotency = createIdempotency();
