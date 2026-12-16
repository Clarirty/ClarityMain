import { createHash } from 'node:crypto';

import { cleanPositionName } from '../../../utils/positionKey.js';

/**
 * Reglas puras de la asignación automática del examen diagnóstico (sin base de datos ni IA).
 * Ver DISENO_EXAMENES_AUTOMATICOS.md, sección 5.3.
 */

/** Roles que reciben examen: quien se capacita. El equipo de Clarity (Developer) nunca. */
const ROLES_WITH_EXAM = new Set(['Usuario', 'Admin']);

/**
 * ¿Esta persona debe recibir su examen automático? Devuelve `{ ok: true }` o `{ ok: false, reason }`.
 * El Admin solo lo recibe si su empresa habilitó que los administradores se capaciten (si no, nunca vería el examen).
 */
export function eligibility(user, { adminsTrained = false } = {}) {
  if (!user) return { ok: false, reason: 'no_user' };
  if (!user.company_id) return { ok: false, reason: 'no_company' };
  if (user.status && user.status !== 'active') return { ok: false, reason: 'inactive' };
  if (!ROLES_WITH_EXAM.has(user.role)) return { ok: false, reason: 'role_not_allowed' };
  if (user.role === 'Admin' && !adminsTrained) return { ok: false, reason: 'admin_not_training' };
  if (user.cargo_status !== 'confirmed') return { ok: false, reason: 'cargo_not_confirmed' };
  if (!cleanPositionName(user.cargo)) return { ok: false, reason: 'no_cargo' };
  return { ok: true };
}

/**
 * La variante con menos exámenes entregados (reparto parejo); si hay empate, la de número menor.
 * @param {{ id: string, variant_no: number }[]} variants
 * @param {Map<string, number>} counts exámenes entregados por id de variante
 */
export function pickVariant(variants, counts) {
  return [...variants].sort((a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) || a.variant_no - b.variant_no)[0] ?? null;
}

/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da siempre el mismo orden. */
export function seededRandom(seed) {
  let state = createHash('sha256').update(String(seed)).digest().readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates con un generador dado. No modifica la lista original. */
export function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Las preguntas de una variante listas para copiarse a un examen: orden de las preguntas y de las opciones mezclados según
 * `seed`, con `correct_index` recalculado, y el vínculo a la pregunta del banco de la que salió (trazabilidad).
 * Las preguntas retiradas del banco no se copian.
 */
export function buildExamQuestions(bankQuestions, seed) {
  const random = seededRandom(seed);
  const usable = bankQuestions.filter((question) => !question.retired_at);
  return shuffled(usable, random).map((question, index) => {
    const order = shuffled(question.options.map((_option, position) => position), random);
    return {
      bank_question_id: question.id,
      skill_id: question.skill_id,
      order_index: index + 1,
      question_text: question.question_text,
      options: order.map((position) => question.options[position]),
      correct_index: order.indexOf(question.correct_index),
      rationale: question.rationale ?? null,
      facet: question.facet ?? null,
      difficulty: question.difficulty ?? null,
    };
  });
}
