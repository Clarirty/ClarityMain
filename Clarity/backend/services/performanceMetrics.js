/**
 * Evolución de una persona a partir de sus exámenes diagnósticos completados.
 * Funciones puras: reciben los resultados ya leídos y devuelven lo que pinta
 * Rendimiento y el panel principal del empleado, siempre comparando "antes"
 * (el examen anterior y el primero) con "ahora" (el más reciente).
 */

export const percent = (correct, total) => (total > 0 ? Math.round((correct / total) * 100) : null);

/** Cambio en puntos y su sentido; `null` si no hay con qué comparar. */
export function compare(current, reference) {
  if (current === null || current === undefined || reference === null || reference === undefined) return { change: null, trend: null };
  const change = current - reference;
  return { change, trend: change > 0 ? 'up' : change < 0 ? 'down' : 'same' };
}

export function performanceStatus(score) {
  if (score === null || score === undefined) return null;
  if (score >= 80) return 'excellent';
  if (score >= 65) return 'good';
  if (score >= 50) return 'developing';
  return 'needs-attention';
}

/**
 * @param {Array}  exams       completados, del más antiguo al más reciente: { id, version, completed_at, correct_count, total_count }
 * @param {Map}    skillScores examId -> Map(skillId -> { correct, total })
 * @param {Map}    names       skillId -> nombre de la competencia
 */
export function buildPerformance({ exams, skillScores = new Map(), names = new Map() }) {
  const ordered = [...exams].sort((a, b) => a.version - b.version);
  if (!ordered.length) return { hasData: false, history: [], competencies: [], kpis: null };

  const skillPercent = (examId, skillId) => {
    const result = skillScores.get(examId)?.get(skillId);
    return result ? percent(result.correct, result.total) : null;
  };

  const history = ordered.map(exam => {
    const skills = {};
    for (const [skillId, result] of skillScores.get(exam.id) || []) skills[skillId] = percent(result.correct, result.total);
    return { id: exam.id, version: exam.version, date: exam.completed_at, overall: percent(exam.correct_count, exam.total_count), skills };
  });

  const latest = ordered.at(-1);
  const earlier = ordered.slice(0, -1);
  const lastSeen = skillId => [...earlier].reverse().map(exam => skillPercent(exam.id, skillId)).find(value => value !== null) ?? null;
  const firstSeen = skillId => ordered.map(exam => skillPercent(exam.id, skillId)).find(value => value !== null) ?? null;

  const competencies = [...(skillScores.get(latest.id)?.keys() || [])].map(skillId => {
    const current = skillPercent(latest.id, skillId);
    const previous = lastSeen(skillId);
    const first = firstSeen(skillId);
    const sincePrevious = compare(current, previous);
    const sinceStart = compare(current, earlier.length ? first : null);
    return {
      skill_id: skillId, name: names.get(skillId) || 'Competencia', current, previous, first: earlier.length ? first : null,
      change: sincePrevious.change, trend: sincePrevious.trend, changeSinceStart: sinceStart.change,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const current = history.at(-1).overall;
  const previous = earlier.length ? history.at(-2).overall : null;
  const first = earlier.length ? history[0].overall : null;
  const sincePrevious = compare(current, previous);
  const sinceStart = compare(current, first);
  const byScore = competencies.filter(item => item.current !== null).sort((a, b) => b.current - a.current);

  return {
    hasData: true,
    history,
    competencies,
    kpis: {
      current, previous, first,
      changeSincePrevious: sincePrevious.change, trendSincePrevious: sincePrevious.trend,
      changeSinceStart: sinceStart.change, trendSinceStart: sinceStart.trend,
      best: byScore[0] ? { name: byScore[0].name, score: byScore[0].current } : null,
      // Con una sola competencia no hay "área de mejora" distinta de la mejor.
      worst: byScore.length > 1 ? { name: byScore.at(-1).name, score: byScore.at(-1).current } : null,
      status: performanceStatus(current),
      exams: ordered.length,
    },
  };
}
