import { accessRequestSchema } from '../validations/accessRequest.js';
import { zodFieldErrors } from '../utils/actionResult.js';

const FALLBACK = 'No pudimos registrar la solicitud. Intente de nuevo en unos minutos.';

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
 * Formulario público de la landing para entornos sin Express (funciones de Vercel). Responde igual que la ruta
 * `POST /api/access-requests`: 201 `{ ok: true }`, 400 con `fieldErrors`, 403 de otro origen o 500 general.
 * Devuelve `{ status, body, headers? }` para que cada plataforma lo escriba a su manera.
 */
export async function handleAccessRequest({ method, headers = {}, body }, { service }) {
  if (method !== 'POST') return { status: 405, headers: { Allow: 'POST' }, body: { error: 'Método no permitido.' } };
  if (!isSameSite({ origin: headers.origin, host: headers.host })) return { status: 403, body: { error: 'Origen no permitido.' } };

  const parsed = accessRequestSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Revisa la información e inténtalo nuevamente.', fieldErrors: zodFieldErrors(parsed.error) } };
  }

  try {
    await service.submit(parsed.data);
    return { status: 201, body: { ok: true } };
  } catch (error) {
    console.error('[access-requests]', error);
    return { status: 500, body: { error: FALLBACK } };
  }
}
