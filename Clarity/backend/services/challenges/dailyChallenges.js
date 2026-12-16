import { randomInt } from 'node:crypto';

/**
 * Cómo se reparten los desafíos del día (lógica pura, sin base de datos).
 *
 *  - Rutina: 1 desafío al día.
 *  - Intensivo: INTENSIVE_PER_DAY al día, cuando la persona no alcanzó la meta del examen diagnóstico por segunda vez
 *    (al menos dos exámenes por debajo de la meta y el último también). Si el último examen alcanza la meta, vuelve
 *    a rutina.
 *  - Se elige al azar, primero entre las competencias que la persona necesita practicar (las que quedaron por debajo
 *    de la meta en su último examen) y entre los desafíos que nunca ha visto.
 *  - Nunca se asigna uno que la persona ya completó: si no quedan nuevos, se asignan menos (los completados siguen en
 *    su lista de anteriores para repasarlos cuando quiera).
 */
export const ROUTINE_PER_DAY = 1;
export const INTENSIVE_PER_DAY = 3;
export const CHALLENGE_TIME_ZONE = 'America/Bogota';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: CHALLENGE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Fecha (AAAA-MM-DD) del día en Colombia para un instante. */
export const challengeDay = (time) => dayFormat.format(new Date(time));

/** Compara nombres de competencias sin importar mayúsculas, tildes ni espacios de más. */
export const normalizeCompetency = (name) => String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

/**
 * Qué necesita practicar la persona según sus exámenes diagnósticos (de `listResults`, el más reciente primero).
 * @returns {{ intensive: boolean, failedExams: number, latestScore: number|null, weakCompetencies: string[] }}
 */
export function practiceNeeds(results, threshold) {
  const exams = Array.isArray(results) ? results : [];
  const latest = exams[0] || null;
  const failedExams = exams.filter(exam => exam.percentage < threshold).length;
  const weakCompetencies = latest
    ? latest.bySkill.filter(skill => skill.total > 0 && Math.round((skill.correct / skill.total) * 100) < threshold).map(skill => skill.skill_name)
    : [];
  return {
    intensive: Boolean(latest) && latest.percentage < threshold && failedExams >= 2,
    failedExams,
    latestScore: latest ? latest.percentage : null,
    weakCompetencies,
  };
}

const takeRandom = (pool, random) => pool.splice(random(pool.length), 1)[0];

/**
 * Elige hasta `count` desafíos al azar sin repetir y sin los que la persona ya completó. Va por grupos, en orden de
 * prioridad: primero las competencias por reforzar y después las demás; dentro de cada una, primero los que nunca ha
 * visto y después los que dejó a medias. Si no alcanzan, devuelve menos.
 * `seenIds` son los que ya se le asignaron alguna vez o ya empezó. `random(n)` devuelve un entero en [0, n);
 * se puede reemplazar en las pruebas.
 */
export function pickChallenges({ candidates, weakCompetencies, completedIds, seenIds = [], excludeIds = [], count, random = randomInt }) {
  const weak = new Set(weakCompetencies.map(normalizeCompetency));
  const completed = new Set(completedIds);
  const seen = new Set(seenIds);
  const excluded = new Set(excludeIds);
  const available = candidates.filter(item => !excluded.has(item.id) && !completed.has(item.id));
  const isWeak = item => weak.has(normalizeCompetency(item.competency));
  const freshness = item => (seen.has(item.id) ? 1 : 0);
  const groups = [];
  for (const wanted of [true, false]) {
    for (const level of [0, 1]) groups.push(available.filter(item => isWeak(item) === wanted && freshness(item) === level));
  }
  const picked = [];
  for (const group of groups) {
    const pool = [...group];
    while (picked.length < count && pool.length) picked.push(takeRandom(pool, random));
    if (picked.length >= count) break;
  }
  return picked;
}
