import { accessRequestSchema } from '../validations/accessRequest.js';
import { zodFieldErrors } from '../utils/actionResult.js';

const FALLBACK = 'No pudimos registrar la solicitud. Intente de nuevo en unos minutos.';
const TOO_MANY = 'Recibimos varias solicitudes seguidas. Intente de nuevo en un rato.';

/** La petición viene del propio sitio: sin `Origin` (herramientas) pasa; con `Origin` debe ser el del mismo servidor. */
function isSameSite({ origin, host }) {
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * IP del cliente detrás del proxy de Vercel: `x-vercel-forwarded-for` (la pone la plataforma) y, si no, `x-forwarded-for`,
 * de la que se toma la primera, que es la del cliente. Sin cabeceras, la del socket. `undefined` si no hay ninguna.
 */
export function clientIp(headers = {}, remoteAddress) {
  const forwarded = headers['x-vercel-forwarded-for'] ?? headers['x-forwarded-for'];
  return String(forwarded ?? remoteAddress ?? '').split(',')[0].trim() || undefined;
}

/**
 * Formulario público de la landing para entornos sin Express (funciones de Vercel). Responde igual que la ruta
 * `POST /api/access-requests`: 201 `{ ok: true }`, 400 con `fieldErrors`, 403 de otro origen, 429 por exceso de envíos
 * o 500 general. `limiter` (opcional) es el tope por IP (utils/windowLimiter.js): solo cuenta lo que se acepta.
 * Devuelve `{ status, body, headers? }` para que cada plataforma lo escriba a su manera.
 */
export async function handleAccessRequest({ method, headers = {}, body, ip }, { service, limiter }) {
  if (method !== 'POST') return { status: 405, headers: { Allow: 'POST' }, body: { error: 'Método no permitido.' } };
  if (!isSameSite({ origin: headers.origin, host: headers.host })) return { status: 403, body: { error: 'Origen no permitido.' } };

  const wait = limiter && ip ? limiter.retryAfter(ip) : 0;
  if (wait > 0) return { status: 429, headers: { 'Retry-After': String(wait) }, body: { error: TOO_MANY } };

  const parsed = accessRequestSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Revisa la información e inténtalo nuevamente.', fieldErrors: zodFieldErrors(parsed.error) } };
  }

  try {
    await service.submit(parsed.data);
    if (limiter && ip) limiter.hit(ip);
    return { status: 201, body: { ok: true } };
  } catch (error) {
    if (error?.status === 429) return { status: 429, headers: { 'Retry-After': '3600' }, body: { error: error.message } };
    console.error('[access-requests]', error);
    return { status: 500, body: { error: FALLBACK } };
  }
}
