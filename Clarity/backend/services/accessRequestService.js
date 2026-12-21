import { supabase } from '../config/supabase.js';
import { inBackground } from '../utils/background.js';
import { notifyAccessRequest } from './accessRequestNotifier.js';
import { statusError } from '../utils/httpErrors.js';

/**
 * Versión del texto de autorización de datos del formulario (src/features/leads, InterestStep).
 * Si ese texto cambia, cambie también esta versión: cada solicitud guarda la que aceptó.
 */
export const CONSENT_VERSION = 'landing-2026-12';

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Tope total de solicitudes nuevas por hora, sin importar quién las envíe. Una landing recibe un puñado al día: esto no
 * molesta a nadie real y acota el daño de un envío masivo con correos distintos, que ningún tope por IP detiene del todo
 * (en Vercel cada instancia lleva su propia cuenta).
 */
export const HOURLY_LIMIT = 30;
const HOUR_MS = 60 * 60 * 1000;

const formatDate = (date) =>
  date.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' });

/**
 * Solicitudes de acceso de la landing (tabla access_requests).
 * La ruta es pública, así que nunca se le dice a quien envía si la solicitud se guardó o se descartó:
 *  - un bot (llenó el campo trampa `website`) no guarda nada;
 *  - el mismo correo dentro de 24 h no crea otra fila ni repite el aviso.
 * El aviso al equipo sale en segundo plano: si falla, la solicitud ya quedó guardada.
 */
export function createAccessRequestService({ db = supabase, notify = notifyAccessRequest, now = () => new Date() } = {}) {
  async function isRepeated(email, at) {
    const since = new Date(at.getTime() - DUPLICATE_WINDOW_MS).toISOString();
    const { data, error } = await db.from('access_requests').select('id').eq('email', email).gte('created_at', since).limit(1);
    if (error) throw error;
    return data.length > 0;
  }

  async function isOverHourlyLimit(at) {
    const since = new Date(at.getTime() - HOUR_MS).toISOString();
    const { data, error } = await db.from('access_requests').select('id').gte('created_at', since).limit(HOURLY_LIMIT);
    if (error) throw error;
    return data.length >= HOURLY_LIMIT;
  }

  async function submit({ website, consent: _consent, ...request }) {
    if (website) return;
    const at = now();
    if (await isRepeated(request.email, at)) return;
    if (await isOverHourlyLimit(at)) throw statusError(429, 'ACCESS_REQUESTS_BUSY', 'Recibimos muchas solicitudes en poco tiempo. Intente de nuevo en un rato.');

    const { error } = await db.from('access_requests').insert({
      name: request.name,
      job_title: request.role,
      email: request.email,
      phone: request.phone || null,
      company: request.company,
      company_size: request.size,
      country: request.country,
      interests: request.interests,
      message: request.message || null,
      consent_at: at.toISOString(),
      consent_version: CONSENT_VERSION,
    });
    if (error) throw error;

    inBackground('access-requests', () => notify({ ...request, consentAt: formatDate(at) }));
  }

  return { submit };
}
