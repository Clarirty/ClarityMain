/**
 * Registro de eventos de los exámenes diagnósticos (tabla `audit_events`, que solo se agrega).
 *
 * Los eventos dicen QUIÉN hizo QUÉ y CUÁNDO, sobre qué cosa y con qué resultado. Nunca llevan textos de preguntas,
 * prompts, respuestas de la IA ni datos personales: solo ids, contadores y códigos. Eso se hace cumplir aquí
 * (`sanitizeDetails`) y no depende de que cada llamador se acuerde.
 */

/** Catálogo cerrado de acciones del diagnóstico. */
export const AUDIT_ACTIONS = Object.freeze([
  'position_detected', 'context_snapshot_created',
  'bank_generation_requested', 'job_started', 'job_retried', 'job_cancelled', 'job_failed', 'job_succeeded',
  'gemini_call', 'quota_pause_started', 'quota_pause_ended',
  'variant_ready', 'variant_failed', 'bank_ready', 'bank_failed', 'bank_retired',
  'question_flagged', 'question_retired',
  'auto_publish_paused', 'auto_publish_resumed',
  'exam_assigned', 'exam_replaced', 'cargo_changed_exam_kept', 'exam_opened', 'exam_submitted',
]);

export const ACTOR_TYPES = Object.freeze(['developer', 'system', 'employee']);
export const SUBJECT_TYPES = Object.freeze(['bank', 'variant', 'job', 'exam', 'question', 'company']);

const MAX_STRING_LENGTH = 200;
const MAX_ARRAY_LENGTH = 50;
const FORBIDDEN_KEYS = new Set(['question', 'questions', 'question_text', 'options', 'prompt', 'response', 'raw', 'text', 'texto', 'brief', 'email', 'correo', 'name', 'full_name', 'nombre']);
const EMAIL_LIKE = /\S+@\S+\.\S+/;

const unsafe = (reason) => Object.assign(new Error(`AUDIT_DETAILS_UNSAFE: ${reason}`), { code: 'AUDIT_DETAILS_UNSAFE' });

function checkValue(key, value) {
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw unsafe(`${key} no es un número válido`);
    return;
  }
  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) throw unsafe(`${key} es demasiado largo para un evento`);
    if (EMAIL_LIKE.test(value)) throw unsafe(`${key} parece un correo`);
    return;
  }
  throw unsafe(`${key} tiene un tipo no permitido`);
}

/** Devuelve `details` si solo trae ids, contadores y códigos; si no, lanza `AUDIT_DETAILS_UNSAFE`. */
export function sanitizeDetails(details = {}) {
  if (details === null || typeof details !== 'object' || Array.isArray(details)) throw unsafe('details debe ser un objeto');
  for (const [key, value] of Object.entries(details)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) throw unsafe(`la clave "${key}" no puede ir en un evento`);
    if (Array.isArray(value)) {
      if (value.length > MAX_ARRAY_LENGTH) throw unsafe(`${key} tiene demasiados elementos`);
      value.forEach((item) => checkValue(key, item));
    } else {
      checkValue(key, value);
    }
  }
  return details;
}

/**
 * @param {{ insertEvent: (row: object) => Promise<void> }} repo
 * @returns {{ record: (event: object) => Promise<void> }}
 */
export function createAuditRecorder(repo) {
  /**
   * @param {{ correlationId?: string|null, actorType?: string, actorId?: string|null, companyId?: string|null,
   *           subjectType: string, subjectId?: string|null, action: string, details?: object }} event
   */
  async function record({ correlationId = null, actorType = 'system', actorId = null, companyId = null, subjectType, subjectId = null, action, details = {} }) {
    if (!AUDIT_ACTIONS.includes(action)) throw Object.assign(new Error(`AUDIT_ACTION_UNKNOWN: ${action}`), { code: 'AUDIT_ACTION_UNKNOWN' });
    if (!ACTOR_TYPES.includes(actorType)) throw Object.assign(new Error(`AUDIT_ACTOR_UNKNOWN: ${actorType}`), { code: 'AUDIT_ACTOR_UNKNOWN' });
    if (!SUBJECT_TYPES.includes(subjectType)) throw Object.assign(new Error(`AUDIT_SUBJECT_UNKNOWN: ${subjectType}`), { code: 'AUDIT_SUBJECT_UNKNOWN' });

    await repo.insertEvent({
      correlation_id: correlationId,
      actor_type: actorType,
      actor_id: actorId,
      company_id: companyId,
      subject_type: subjectType,
      subject_id: subjectId === null || subjectId === undefined ? null : String(subjectId),
      action,
      details: sanitizeDetails(details),
    });
  }

  return { record };
}
