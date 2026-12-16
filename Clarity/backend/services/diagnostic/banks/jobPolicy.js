/**
 * Reglas de la cola de generación de bancos, sin acceso a datos (fáciles de probar y de ajustar).
 * Ver DISENO_EXAMENES_AUTOMATICOS.md, secciones 5.2 y 6.
 */

/** Variantes por banco (D2): una persona sola no necesita pool; dos o más reparten 2 variantes. */
export const VARIANTS_PER_BANK = 2;
export const variantsFor = (people) => (Number(people) >= 2 ? VARIANTS_PER_BANK : 1);

export const MAX_ATTEMPTS = 5;
/** Cuánto dura el arrendamiento de un trabajo. Debe superar lo que tarda una generación (hasta 2 intentos de ~90 s). */
export const LEASE_SECONDS = 300;
/** Si la variante anterior aún no está lista, se vuelve a mirar en tantos segundos (sin gastar un intento). */
export const DEPENDENCY_WAIT_SECONDS = 20;
/** Pausa por cuota cuando Google no dice cuánto esperar. */
export const DEFAULT_QUOTA_PAUSE_SECONDS = 300;

// Espera antes de reintentar un fallo: 1 min, 5, 15, 60, 180.
const BACKOFF_SECONDS = [60, 300, 900, 3600, 10_800];
const JITTER = 0.2;

/** Espera tras `attempts` intentos fallidos, con variación (±20 %) para que varios trabajos no reintenten a la vez. */
export function backoffSeconds(attempts, random = Math.random) {
  const base = BACKOFF_SECONDS[Math.min(Math.max(attempts, 1), BACKOFF_SECONDS.length) - 1];
  const spread = (random() * 2 - 1) * JITTER;
  return Math.max(1, Math.round(base * (1 + spread)));
}

/** Posición de una pregunta dentro de la variante: las competencias van por orden y cada una deja 10 huecos. */
export const QUESTIONS_SLOT = 10;
export const orderIndexFor = (skillPosition, questionNumber) => skillPosition * QUESTIONS_SLOT + questionNumber;

/** Llave que impide duplicar un trabajo activo (coincide con el índice único parcial de la migración). */
export const bankJobDedupeKey = (bankId, variantNo) => `bank:${bankId}:v${variantNo}`;

/** Códigos de error de un trabajo (quedan en `error_code`). */
export const JOB_ERRORS = Object.freeze({
  MAX_ATTEMPTS: 'max_attempts',
  GENERATION_FAILED: 'generation_failed',
  DEPENDENCY_FAILED: 'dependency_failed',
  BANK_RETIRED: 'bank_retired',
  UNEXPECTED: 'unexpected',
});

/**
 * Enfoque obligatorio de cada variante, para que no repita los escenarios de la anterior. Mostrarle las preguntas anteriores a
 * un modelo pequeño no sirve (las copia: similitud ~0.8–1.0); con un enfoque distinto y las facetas ya usadas baja a ~0.1.
 */
const VARIANT_ANGLES = [
  null,
  'plantea situaciones con OTRA área de la empresa, con un cliente o con un proveedor (no el trabajo diario de la persona), con personajes, datos y desenlaces distintos a los habituales.',
  'plantea situaciones excepcionales (un cierre con poco tiempo, una auditoría, la falla de un sistema o un cambio de prioridades), con personajes, datos y desenlaces distintos a los habituales.',
];
export const variantAngle = (variantNo) => VARIANT_ANGLES[Math.min(variantNo, VARIANT_ANGLES.length) - 1] ?? null;
