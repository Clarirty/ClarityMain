import { CHALLENGES } from '../challenges/challengeCatalog.js';
import { normalizeCompetency } from '../challenges/dailyChallenges.js';
import { HttpError } from '../../utils/httpErrors.js';

/**
 * Competencias que usan los desafíos (se escriben en código y cambian por PR), agrupadas por su nombre
 * normalizado: es la misma comparación que hace el motor de desafíos con los resultados del diagnóstico.
 * @returns {Map<string, { competency: string, titles: string[] }>}
 */
export function challengeCompetencies(challenges = CHALLENGES.values()) {
  const byKey = new Map();
  for (const challenge of challenges) {
    const key = normalizeCompetency(challenge.competency);
    const group = byKey.get(key) ?? { competency: challenge.competency, titles: [] };
    group.titles.push(challenge.title);
    byKey.set(key, group);
  }
  return byKey;
}

/** Un desafío dejaría de encontrar su competencia si esta habilidad cambia de nombre o se borra. */
export function assertNotChallengeCompetency(currentName, nextName = null) {
  const group = challengeCompetencies().get(normalizeCompetency(currentName));
  if (!group || (nextName !== null && normalizeCompetency(nextName) === normalizeCompetency(currentName))) return;
  throw new HttpError(409, `"${currentName}" es la competencia de ${group.titles.length === 1 ? 'un desafío' : `${group.titles.length} desafíos`} (${group.titles.join(', ')}). Cambia primero el desafío en el catálogo (por PR) y luego la taxonomía.`);
}

const detailOf = (message, code) => message.slice(message.indexOf(code) + code.length).replace(/^:\s*/, '').trim();

/** Traduce los errores de las funciones de taxonomía de la base a mensajes para la persona. */
export function taxonomyDbError(error) {
  const message = String(error?.message ?? '');
  if (error?.code === '23505') return new HttpError(409, 'Ya existe una habilidad con ese nombre.');
  if (message.includes('TAXONOMY_GENERATION_ACTIVE')) return new HttpError(409, 'La IA está generando exámenes en este momento. Espera a que termine y vuelve a intentarlo.');
  if (message.includes('TAXONOMY_DECISION_MISSING')) return new HttpError(409, `"${detailOf(message, 'TAXONOMY_DECISION_MISSING')}" empezó a usarse mientras revisabas el plan. Vuelve a revisarlo.`);
  if (/TAXONOMY_DECISION_(TARGET|INVALID|UNKNOWN)/.test(message)) return new HttpError(409, 'La taxonomía cambió mientras revisabas el plan. Vuelve a revisarlo.');
  if (message.includes('TAXONOMY_DUPLICATE_SKILL')) return new HttpError(400, `"${detailOf(message, 'TAXONOMY_DUPLICATE_SKILL')}" está repetida en la lista.`);
  if (message.includes('TAXONOMY_INVALID_ROW') || message.includes('TAXONOMY_EMPTY')) return new HttpError(400, 'Cada fila necesita categoría, subcategoría y habilidad.');
  if (message.includes('SKILL_IN_USE')) return new HttpError(409, `"${detailOf(message, 'SKILL_IN_USE')}" se usa en cursos, exámenes o asignaciones, así que no se borra. Para quitarla, usa "Reemplazar taxonomía" y elige a cuál pasa lo suyo.`);
  if (message.includes('SKILL_NOT_FOUND')) return new HttpError(404, 'Esa habilidad ya no existe. Recarga la lista.');
  return error;
}
