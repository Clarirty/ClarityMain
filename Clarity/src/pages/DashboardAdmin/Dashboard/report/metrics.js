/** Cifras del Resumen y del Detallado que se derivan del informe ya recibido (sin pedir nada nuevo). */

const mean = values => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);
const byName = (a, b) => a.localeCompare(b, 'es');

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Reparto de personas: en meta, por mejorar, requiere atención y sin diagnóstico. */
export function statusBuckets(report) {
  const people = report.people || [];
  const threshold = report.threshold || 70;
  const total = report.summary?.people || 0;
  const assessed = report.summary?.assessed || 0;
  const attention = report.summary?.atRisk?.count || 0;
  const inGoal = Math.min(Math.max(0, assessed - attention), people.filter(person => Number.isFinite(person.overall) && person.overall >= threshold && !person.needsAttention).length);
  return { goal: inGoal, improve: Math.max(0, assessed - attention - inGoal), attention, none: Math.max(0, total - assessed), total };
}

/** Estado de una persona, con las mismas cuatro categorías del reparto. */
export function personStatus(person, threshold = 70) {
  if (person.overall === null || person.overall === undefined) return { key: 'none', label: 'Sin diagnóstico' };
  if (person.courses?.overdue > 0 || (person.gapsCount > 0 && person.overall < threshold)) return { key: 'attention', label: 'Requiere atención' };
  if (person.overall < threshold || person.gapsCount > 0) return { key: 'improve', label: 'Por mejorar' };
  return { key: 'goal', label: 'En meta' };
}

export function teamAverage(report) {
  const current = report.summary?.average?.current;
  if (Number.isFinite(current)) return current;
  return mean((report.people || []).map(person => person.overall).filter(Number.isFinite));
}

/** Fecha del diagnóstico más reciente de la empresa, o `null`. */
export function latestExamDate(report) {
  const dates = (report?.people || []).map(person => person.lastExamDate).filter(Boolean).sort();
  return dates.at(-1) || null;
}

/** Lo que conviene hacer ahora, como mucho tres cosas, sobre el equipo o sobre una persona. */
export function nextActions(report, person) {
  const threshold = report.threshold || 70;
  if (person) {
    const weak = (person.skillDetails || []).filter(skill => Number.isFinite(skill.score) && skill.score < threshold)
      .sort((a, b) => a.score - b.score || byName(a.name, b.name)).slice(0, 2)
      .map(skill => ({ key: `skill:${skill.id}`, title: `Refuerza ${skill.name}`, detail: `Está en ${skill.score}%; la meta es ${threshold}%`, action: 'assign' }));
    const overdue = person.courses?.overdue || 0;
    if (overdue) weak.push({ key: 'overdue', title: `Haz seguimiento a ${plural(overdue, 'curso vencido', 'cursos vencidos')}`, detail: 'El plazo ya pasó', action: 'team' });
    if (person.overall === null) weak.push({ key: 'pending', title: 'Pídele su diagnóstico', detail: 'Sin él no sabemos dónde están sus brechas', action: 'team' });
    return weak;
  }
  const actions = decisionRows(report).slice(0, 2)
    .map(row => ({ key: `skill:${row.id}`, title: `Refuerza ${row.name} en ${row.area}`, detail: `${row.below} de ${row.people} con diagnóstico están bajo la meta`, action: 'assign' }));
  const none = statusBuckets(report).none;
  if (none) actions.push({ key: 'none', title: `Pide el diagnóstico a ${plural(none, 'persona', 'personas')}`, detail: 'Sin él no sabemos dónde están sus brechas', action: 'who' });
  return actions;
}

/**
 * Competencias con personas bajo la meta, ordenadas por personas × puntos que faltan. La prioridad reparte
 * esa lista en tercios: alta, media y baja.
 */
export function decisionRows(report) {
  const threshold = report.threshold || 70;
  const rows = (report.competencies || []).filter(item => item.below > 0)
    .map(item => ({ ...item, weight: item.below * Math.max(1, threshold - item.current) }))
    .sort((a, b) => b.weight - a.weight || byName(a.name, b.name));
  const top = rows[0]?.weight || 0;
  return rows.map(row => ({ ...row, priority: row.weight >= top * 0.66 ? 'high' : row.weight >= top * 0.33 ? 'medium' : 'low' }));
}

/** Antes y ahora de cada área, para el equipo y, si se eligió, para una persona. */
export function evolutionRows(report, person) {
  const areas = (report.areas || []).filter(area => Number.isFinite(area.current));
  return areas.map(area => {
    const row = { area: area.name, team: { now: area.current, before: Number.isFinite(area.change) ? area.current - area.change : null } };
    if (!person) return row;
    const skills = (person.skillDetails || []).filter(skill => skill.area === area.name && Number.isFinite(skill.score));
    const paired = skills.filter(skill => Number.isFinite(skill.previous));
    const now = mean(skills.map(skill => skill.score));
    return { ...row, person: now === null ? null : { now, before: paired.length ? now - (mean(paired.map(skill => skill.score)) - mean(paired.map(skill => skill.previous))) : null } };
  }).filter(row => !person || row.person);
}

/** La competencia con menor promedio entre las personas dadas; con `area`, solo las de esa área. */
export function weakestSkill(people, area) {
  const scores = new Map();
  for (const person of people) {
    for (const skill of person.skillDetails || []) {
      if (!Number.isFinite(skill.score) || (area && skill.area !== area)) continue;
      const entry = scores.get(skill.name) || [];
      entry.push(skill.score);
      scores.set(skill.name, entry);
    }
  }
  return [...scores].map(([name, values]) => [name, mean(values)]).sort((a, b) => a[1] - b[1] || byName(a[0], b[0]))[0]?.[0] || null;
}

/** Qué competencias subieron y bajaron en una persona entre sus dos últimos diagnósticos. */
export function personSkillMoves(person) {
  const skills = (person?.skillDetails || []).filter(skill => Number.isFinite(skill.previous));
  return {
    up: skills.filter(skill => skill.score > skill.previous).map(skill => skill.name),
    down: skills.filter(skill => skill.score < skill.previous).map(skill => skill.name),
  };
}

/** Por competencia: cuántas personas subieron, bajaron o siguieron igual, y el promedio de antes y ahora. */
export function competencyMoves(report) {
  return (report.competencies || []).filter(item => Number.isFinite(item.change)).map(item => {
    const pairs = (report.people || []).flatMap(person => (person.skillDetails || []).filter(skill => skill.id === item.id && Number.isFinite(skill.previous)));
    return {
      id: item.id, name: item.name, previous: item.previous, current: item.current,
      up: pairs.filter(skill => skill.score > skill.previous).length,
      down: pairs.filter(skill => skill.score < skill.previous).length,
      same: pairs.filter(skill => skill.score === skill.previous).length,
    };
  });
}
