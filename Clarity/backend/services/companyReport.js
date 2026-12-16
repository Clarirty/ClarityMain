/**
 * Informe de gestión de la empresa a partir de los diagnósticos de su equipo.
 * Funciones puras (sin acceso a la base) para poder probarlas con casos chicos.
 *
 * Idea central: cada persona tiene una historia de diagnósticos. "Ahora" es el
 * más reciente y "antes" el anterior; los cambios se calculan comparando a las
 * mismas personas entre sí (no promedios de grupos distintos), para que una
 * mejora o un retroceso sea real y no un efecto de quién rindió el examen.
 */

export const THRESHOLD = 70;
const NO_CARGO = 'Sin cargo definido';

const mean = values => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const rounded = value => (value === null || value === undefined ? null : Math.round(value));
const percent = (correct, total) => (total > 0 ? (correct / total) * 100 : null);
const trendOf = change => (change === null || change === undefined ? null : change > 0 ? 'up' : change < 0 ? 'down' : 'same');
const byName = (a, b) => a.localeCompare(b, 'es');

/** Cambio medio de quienes tienen medición anterior y actual (misma gente en ambas). */
function pairedChange(pairs) {
  const deltas = pairs.filter(pair => pair.previous !== null && pair.current !== null).map(pair => pair.current - pair.previous);
  return { change: deltas.length ? Math.round(mean(deltas)) : null, count: deltas.length };
}

const band = score => (score >= THRESHOLD ? 'ok' : score >= 50 ? 'mid' : 'low');
const countBands = scores => scores.reduce((bands, score) => ({ ...bands, [band(score)]: bands[band(score)] + 1 }), { ok: 0, mid: 0, low: 0 });

export const LEVELS = [
  { key: 'excellent', label: 'Excelente', min: 80 },
  { key: 'good', label: 'Adecuado', min: THRESHOLD },
  { key: 'developing', label: 'En desarrollo', min: 50 },
  { key: 'critical', label: 'Crítico', min: 0 },
];
const levelOf = score => LEVELS.find(level => score >= level.min).key;

/**
 * Resultados de una persona ya filtrados por área: por examen, el porcentaje de
 * cada competencia y el general. Sin examen que cuente en el alcance, la persona
 * no tiene "historia".
 */
function scopedHistory(person, skills, area) {
  return [...person.exams].sort((a, b) => a.version - b.version).map(exam => {
    const entries = Object.entries(exam.skills || {}).filter(([skillId, result]) => result.total > 0 && (!area || skills.get(skillId)?.area === area));
    if (area && !entries.length) return null;
    const bySkill = Object.fromEntries(entries.map(([skillId, result]) => [skillId, percent(result.correct, result.total)]));
    const correct = entries.reduce((sum, [, result]) => sum + result.correct, 0);
    const total = entries.reduce((sum, [, result]) => sum + result.total, 0);
    const overall = total > 0 ? percent(correct, total) : (area ? null : percent(exam.correct, exam.total));
    return overall === null ? null : { version: exam.version, date: exam.date, overall, skills: bySkill };
  }).filter(Boolean);
}

/**
 * @param {Array} people  [{ id, name, cargo, pending, courses: { active, completed, overdue }, exams: [{ version, date, correct, total, skills: { id: { correct, total } } }] }]
 * @param {Map}   skills  skillId -> { name, area }
 * @param {Map}   subcategoriesByArea  área -> nombres de todas sus subcategorías en la taxonomía, evaluadas o no
 * @param {{ person?: string, cargo?: string, area?: string, memberIds?: Set<string> }} filters  memberIds: integrantes de un grupo
 */
export function buildCompanyReport({ people, skills = new Map(), subcategoriesByArea = new Map(), filters = {} }) {
  const areas = [...new Set([...skills.values()].map(skill => skill.area).filter(Boolean))].sort(byName);
  const options = {
    people: people.map(person => ({ id: person.id, name: person.name })).sort((a, b) => byName(a.name, b.name)),
    cargos: [...new Set(people.map(person => person.cargo || NO_CARGO))].sort(byName),
    areas,
  };

  const scopedPeople = people
    .filter(person => (!filters.person || person.id === filters.person) && (!filters.cargo || (person.cargo || NO_CARGO) === filters.cargo)
      && (!filters.memberIds || filters.memberIds.has(person.id)))
    .map(person => {
      const history = scopedHistory(person, skills, filters.area);
      const latest = history.at(-1) || null;
      const previous = history.length > 1 ? history.at(-2) : null;
      return { ...person, cargo: person.cargo || NO_CARGO, history, latest, previous };
    });

  const assessed = scopedPeople.filter(person => person.latest);
  const repeaters = assessed.filter(person => person.previous);

  // ── Resumen
  const averageNow = rounded(mean(assessed.map(person => person.latest.overall)));
  const averageChange = pairedChange(repeaters.map(person => ({ previous: person.previous.overall, current: person.latest.overall })));
  const people_change = repeaters.map(person => ({ person, change: Math.round(person.latest.overall - person.previous.overall) }));
  const hasGap = person => Object.values(person.latest.skills).some(score => score < THRESHOLD);
  const atRiskPeople = assessed.filter(hasGap);
  const previousAtRisk = repeaters.filter(person => Object.values(person.previous.skills).some(score => score < THRESHOLD)).length;
  const gaps = assessed.reduce((sum, person) => sum + Object.values(person.latest.skills).filter(score => score < THRESHOLD).length, 0);
  const summary = {
    people: scopedPeople.length,
    assessed: assessed.length,
    pending: scopedPeople.filter(person => person.pending).length,
    coverage: scopedPeople.length ? Math.round((assessed.length / scopedPeople.length) * 100) : null,
    average: { current: averageNow, change: averageChange.change, trend: trendOf(averageChange.change), repeaters: averageChange.count },
    improved: people_change.filter(item => item.change > 0).length,
    declined: people_change.filter(item => item.change < 0).length,
    steady: people_change.filter(item => item.change === 0).length,
    atRisk: { count: atRiskPeople.length, ofRepeaters: repeaters.filter(hasGap).length, previousOfRepeaters: previousAtRisk },
    gaps,
  };

  // ── Distribución de personas por nivel (según su último diagnóstico)
  const levels = [
    ...LEVELS.map(level => ({ key: level.key, label: level.label, count: assessed.filter(person => levelOf(person.latest.overall) === level.key).length })),
    { key: 'none', label: 'Sin diagnóstico', count: scopedPeople.length - assessed.length },
  ];

  // ── Tendencia: promedio del equipo en cada "ronda" (1.º, 2.º... diagnóstico de cada persona)
  const rounds = Math.max(0, ...assessed.map(person => person.history.length));
  const trend = Array.from({ length: rounds }, (_, index) => {
    const scores = assessed.filter(person => person.history[index]).map(person => person.history[index].overall);
    return { round: index + 1, average: rounded(mean(scores)), people: scores.length };
  }).filter(point => point.people > 0);

  // ── Competencias: valor actual, anterior (de las mismas personas) y cuántas personas están bajo el umbral
  const skillIds = [...new Set(assessed.flatMap(person => Object.keys(person.latest.skills)))];
  const competencies = skillIds.map(skillId => {
    const rows = assessed.map(person => {
      const current = person.latest.skills[skillId] ?? null;
      const before = [...person.history].reverse().slice(1).find(entry => entry.skills[skillId] !== undefined);
      return { current, previous: before ? before.skills[skillId] : null };
    }).filter(row => row.current !== null);
    const change = pairedChange(rows);
    return {
      id: skillId, name: skills.get(skillId)?.name || 'Competencia', area: skills.get(skillId)?.area || 'General', subcategory: skills.get(skillId)?.subcategory || 'General',
      current: rounded(mean(rows.map(row => row.current))),
      previous: rounded(mean(rows.filter(row => row.previous !== null).map(row => row.previous))),
      change: change.change, trend: trendOf(change.change), people: rows.length,
      below: rows.filter(row => row.current < THRESHOLD).length,
    };
  }).sort((a, b) => a.current - b.current || byName(a.name, b.name));

  // ── Mapa de calor: personas (filas) x competencias (columnas). Cada celda trae el resultado
  // de la persona y el anterior, para marcar si subió o bajó. Las columnas se agrupan por área
  // (la más débil primero) y dentro del área de la competencia más débil a la más fuerte; las
  // filas van de menor a mayor resultado y al final quienes aún no tienen diagnóstico.
  const priorValue = (person, skillId) => {
    const before = [...person.history].reverse().slice(1).find(entry => entry.skills[skillId] !== undefined);
    return before ? Math.round(before.skills[skillId]) : null;
  };
  const areaAverage = area => mean(competencies.filter(item => item.area === area).map(item => item.current));
  const columns = competencies
    .map(item => ({ id: item.id, name: item.name, area: item.area, average: item.current, previous: item.previous, change: item.change, trend: item.trend, people: item.people }))
    .sort((a, b) => areaAverage(a.area) - areaAverage(b.area) || byName(a.area, b.area) || a.average - b.average || byName(a.name, b.name));
  const matrixRows = [
    ...assessed.map(person => ({
      id: person.id, name: person.name, cargo: person.cargo, pending: false,
      overall: Math.round(person.latest.overall),
      change: person.previous ? Math.round(person.latest.overall - person.previous.overall) : null,
      cells: Object.fromEntries(Object.entries(person.latest.skills).map(([skillId, score]) => [skillId, { score: Math.round(score), previous: priorValue(person, skillId) }])),
    })).sort((a, b) => a.overall - b.overall || byName(a.name, b.name)),
    ...scopedPeople.filter(person => !person.latest)
      .map(person => ({ id: person.id, name: person.name, cargo: person.cargo, pending: Boolean(person.pending), overall: null, change: null, cells: {} }))
      .sort((a, b) => byName(a.name, b.name)),
  ];
  const matrix = { columns, rows: matrixRows };

  // ── Áreas: cuántos resultados caen en cada nivel y cómo cambió el promedio
  const areaNames = [...new Set(competencies.map(item => item.area))];
  const areaRows = areaNames.map(name => {
    const ids = new Set(competencies.filter(item => item.area === name).map(item => item.id));
    const latestScores = assessed.flatMap(person => Object.entries(person.latest.skills).filter(([id]) => ids.has(id)).map(([, score]) => score));
    const pairs = assessed.flatMap(person => {
      const before = person.previous;
      return Object.entries(person.latest.skills).filter(([id]) => ids.has(id)).map(([id, score]) => ({ current: score, previous: before && before.skills[id] !== undefined ? before.skills[id] : null }));
    });
    const change = pairedChange(pairs);
    return {
      name, current: rounded(mean(latestScores)), change: change.change, trend: trendOf(change.change),
      results: latestScores.length, bands: countBands(latestScores),
      peopleBelow: assessed.filter(person => Object.entries(person.latest.skills).some(([id, score]) => ids.has(id) && score < THRESHOLD)).length,
      // Todas las subcategorías del área, para que el panel muestre también las que nadie ha evaluado.
      subcategories: subcategoriesByArea.get(name) || [],
    };
  }).sort((a, b) => a.current - b.current || byName(a.name, b.name));

  // ── Cargos: promedio, personas con brechas y cambio entre diagnósticos
  const cargoRows = [...new Set(scopedPeople.map(person => person.cargo))].map(name => {
    const members = scopedPeople.filter(person => person.cargo === name);
    const done = members.filter(person => person.latest);
    const change = pairedChange(done.filter(person => person.previous).map(person => ({ previous: person.previous.overall, current: person.latest.overall })));
    return {
      name, people: members.length, assessed: done.length, pending: members.filter(person => person.pending).length,
      average: rounded(mean(done.map(person => person.latest.overall))), change: change.change, trend: trendOf(change.change),
      atRisk: done.filter(hasGap).length, bands: countBands(done.map(person => person.latest.overall)),
    };
  }).sort((a, b) => (a.average ?? 101) - (b.average ?? 101) || byName(a.name, b.name));

  // ── Quién mejoró y quién empeoró (personas y competencias)
  const toMover = item => ({ id: item.person.id, name: item.person.name, cargo: item.person.cargo, previous: Math.round(item.person.previous.overall), current: Math.round(item.person.latest.overall), change: item.change });
  const withChange = competencies.filter(item => item.change !== null);
  const movers = {
    people: {
      improved: people_change.filter(item => item.change > 0).sort((a, b) => b.change - a.change).slice(0, 5).map(toMover),
      declined: people_change.filter(item => item.change < 0).sort((a, b) => a.change - b.change).slice(0, 5).map(toMover),
    },
    competencies: {
      improved: withChange.filter(item => item.change > 0).sort((a, b) => b.change - a.change).slice(0, 5),
      declined: withChange.filter(item => item.change < 0).sort((a, b) => a.change - b.change).slice(0, 5),
    },
  };

  // ── Aprendizaje en marcha
  const sum = key => scopedPeople.reduce((total, item) => total + (item.courses?.[key] || 0), 0);
  const active = sum('active'); const completed = sum('completed');
  const courses = { active, completed, overdue: sum('overdue'), completionRate: active + completed ? Math.round((completed / (active + completed)) * 100) : null };

  // ── Auditoría por trabajador e impacto de la plataforma
  const auditPeople = buildAuditPeople(scopedPeople, skills, priorValue);
  const impact = buildImpactSummary(scopedPeople, auditPeople);

  return { filters: options, threshold: THRESHOLD, summary, levels, trend, competencies, matrix, areas: areaRows, cargos: cargoRows, movers, courses, people: auditPeople, impact };
}

/** Construye la ficha trazable por trabajador para auditoría y panel de detalle. */
function buildAuditPeople(scopedPeople, skills, priorValue) {
  return scopedPeople.map(person => {
    const overall = person.latest ? Math.round(person.latest.overall) : null;
    const previous = person.previous ? Math.round(person.previous.overall) : null;
    const change = previous !== null ? Math.round(person.latest.overall - person.previous.overall) : null;
    const skillDetails = person.latest
      ? Object.entries(person.latest.skills)
          .map(([skillId, score]) => ({
            id: skillId,
            name: skills.get(skillId)?.name || 'Competencia',
            area: skills.get(skillId)?.area || 'General',
            subcategory: skills.get(skillId)?.subcategory || 'General',
            score: Math.round(score),
            previous: priorValue(person, skillId),
          }))
          .sort((a, b) => a.score - b.score || byName(a.name, b.name))
      : [];
    const gapsCount = skillDetails.filter(skill => skill.score < THRESHOLD).length;
    const activeCount = person.courses?.active || 0;
    const completedCount = person.courses?.completed || 0;
    const overdueCount = person.courses?.overdue || 0;
    const pending = Boolean(person.pending);

    return {
      id: person.id,
      name: person.name,
      email: person.email || null,
      cargo: person.cargo,
      pending,
      overall,
      previous,
      change,
      lastExamDate: person.latest?.date || null,
      versionsCount: person.history.length,
      exams: person.history.map(entry => ({ version: entry.version, date: entry.date, overall: Math.round(entry.overall) })),
      skillDetails,
      gapsCount,
      courses: {
        active: activeCount,
        completed: completedCount,
        overdue: overdueCount,
        total: activeCount + completedCount,
        items: person.courseItems || [],
      },
      needsAttention: overdueCount > 0 || pending || gapsCount > 0 || (overall !== null && overall < THRESHOLD),
    };
  }).sort((a, b) => Number(b.needsAttention) - Number(a.needsAttention) || (b.courses.overdue - a.courses.overdue) || ((a.overall ?? 101) - (b.overall ?? 101)) || byName(a.name, b.name));
}

/** Mide el impacto de la formación en el desempeño diagnóstico y cierre de brechas. */
function buildImpactSummary(scopedPeople, auditPeople) {
  const assessed = auditPeople.filter(person => person.overall !== null);
  const withCourse = assessed.filter(person => person.courses.completed > 0);
  const withoutCourse = assessed.filter(person => person.courses.completed === 0);
  const withCourseRepeaters = withCourse.filter(person => person.change !== null);

  let gapsClosed = 0;
  let totalEvaluatedSkills = 0;
  for (const person of scopedPeople) {
    if (!person.latest) continue;
    const entries = Object.entries(person.latest.skills);
    totalEvaluatedSkills += entries.length;
    if (!person.previous) continue;
    for (const [skillId, score] of entries) {
      const prevScore = person.previous.skills[skillId];
      if (prevScore !== undefined && prevScore < THRESHOLD && score >= THRESHOLD) gapsClosed += 1;
    }
  }

  return {
    withCompletedCourse: {
      count: withCourse.length,
      average: rounded(mean(withCourse.map(person => person.overall))),
      repeaters: withCourseRepeaters.length,
      averageChange: rounded(mean(withCourseRepeaters.map(person => person.change))),
      improved: withCourseRepeaters.filter(person => person.change > 0).length,
    },
    withoutCompletedCourse: {
      count: withoutCourse.length,
      average: rounded(mean(withoutCourse.map(person => person.overall))),
    },
    gapsClosed,
    totalEvaluatedSkills,
  };
}
