/** Datos del radar y sus prioridades, usando solo resultados realmente evaluados. */
export function areaComparison(report, person) {
  const areas = (report?.areas || []).filter(area => Number.isFinite(area.current));
  if (!person) return areas.map(area => ({ area: area.name, team: area.current, score: area.current }));
  const byArea = new Map();
  for (const skill of person.skillDetails || []) {
    if (!Number.isFinite(skill.score)) continue;
    const scores = byArea.get(skill.area) || [];
    scores.push(skill.score);
    byArea.set(skill.area, scores);
  }
  return areas.filter(area => byArea.has(area.name)).map(area => ({
    area: area.name,
    team: area.current,
    score: Math.round(byArea.get(area.name).reduce((sum, value) => sum + value, 0) / byArea.get(area.name).length),
  }));
}

export function prioritiesFor(report, person) {
  const areaRows = areaComparison(report, person);
  const skills = person
    ? (person.skillDetails || []).map(skill => ({ ...skill, value: skill.score }))
    : (report?.competencies || []).map(skill => ({ ...skill, value: skill.current }));
  // Todas las áreas evaluadas (las mismas del mapa), de la más baja a la más alta.
  return areaRows.slice().sort((a, b) => a.score - b.score || a.area.localeCompare(b.area, 'es')).map(area => {
    const bySubcategory = new Map();
    for (const skill of skills.filter(item => item.area === area.area && Number.isFinite(item.value))) {
      const name = skill.subcategory || 'General';
      const group = bySubcategory.get(name) || [];
      group.push({ id: skill.id, name: skill.name, score: skill.value });
      bySubcategory.set(name, group);
    }
    const subcategories = [...bySubcategory].map(([name, entries]) => ({
      name,
      skills: entries.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, 'es')).slice(0, 1),
    })).sort((a, b) => a.skills[0].score - b.skills[0].score || a.name.localeCompare(b.name, 'es'));
    // Al final, las subcategorías del área sin habilidades calificadas: se ven como "Sin evaluar" (sin porcentaje).
    const reportArea = report.areas.find(item => item.name === area.area);
    const unevaluated = (reportArea?.subcategories || [])
      .filter(name => !bySubcategory.has(name))
      .map(name => ({ name, skills: [] }));
    return {
      id: area.area, name: area.area, score: area.score,
      peopleBelow: person ? null : reportArea?.peopleBelow ?? 0,
      subcategories: [...subcategories, ...unevaluated],
    };
  });
}

const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
const peopleLabel = count => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/**
 * Puntos de la línea de evolución. Sin persona: promedio del equipo en cada
 * ronda (1.er diagnóstico de cada uno, 2.º, ...). Con persona: su resultado en
 * cada examen y, como comparación, el promedio del equipo en esa misma ronda.
 */
export function trendPoints(report, person) {
  const team = report?.trend || [];
  if (!person) return team.filter(point => Number.isFinite(point.average)).map(point => ({ label: `Examen ${point.round}`, primary: point.average, hint: peopleLabel(point.people) }));
  return (person.exams || []).filter(exam => Number.isFinite(exam.overall)).map((exam, index) => ({
    label: `Examen ${index + 1}`,
    primary: exam.overall,
    compare: team.find(point => point.round === index + 1)?.average ?? null,
    hint: exam.date ? shortDate(exam.date) : undefined,
  }));
}
