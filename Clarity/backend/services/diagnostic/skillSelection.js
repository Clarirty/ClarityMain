/** Un examen diagnóstico evalúa como máximo 9 competencias (3 preguntas cada una). */
export const MAX_SKILLS_PER_EXAM = 9;

/**
 * Reduce una selección de competencias al máximo permitido sin perder la
 * variedad: toma por turnos una de cada categoría, respetando dentro de cada
 * una el orden de prioridad recibido. Devuelve los ids, sin repetir.
 *
 * @param {{ id: string, categoryName?: string | null }[]} skills - En orden de prioridad
 */
export function capSkillSelection(skills, max = MAX_SKILLS_PER_EXAM) {
  const seen = new Set();
  const ordered = [];
  const groups = new Map();
  for (const skill of skills) {
    if (seen.has(skill.id)) continue;
    seen.add(skill.id);
    ordered.push(skill.id);
    const category = skill.categoryName || 'General';
    groups.set(category, [...(groups.get(category) || []), skill.id]);
  }
  if (ordered.length <= max) return ordered;

  const picked = [];
  for (let round = 0; picked.length < max; round++) {
    for (const ids of groups.values()) {
      if (ids[round] !== undefined && picked.length < max) picked.push(ids[round]);
    }
  }
  return picked;
}
