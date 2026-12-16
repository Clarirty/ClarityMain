/**
 * "Antes y después" de una persona: qué hizo (cursos y desafíos) y si eso se ve en sus exámenes diagnósticos, por
 * competencia. Función pura (sin base) para poder probarla con casos chicos.
 *
 * Por competencia: "antes" es su resultado en el PRIMER diagnóstico que la midió y "después", en el ÚLTIMO (si hay
 * más de uno). Se marca si la trabajó (curso completado o desafío terminado de esa competencia) y si lo hizo ENTRE
 * esas dos mediciones: solo así el cambio puede leerse como efecto de lo que practicó.
 */
import { normalizeCompetency } from './challenges/dailyChallenges.js';

const percent = (correct, total) => (total > 0 ? Math.round((correct / total) * 100) : null);
const mean = values => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);
const byName = (a, b) => a.localeCompare(b, 'es');
const time = value => (value ? Date.parse(value) : NaN);
const between = (date, from, to) => Number.isFinite(time(date)) && time(date) > time(from) && time(date) <= time(to);

/**
 * @param {object} input
 * @param {{ id, name, cargo }} input.person
 * @param {{ version, date, correct, total, skills: Record<string, { correct, total }> }[]} input.exams  completados
 * @param {Map<string, { name, area }>} input.skills
 * @param {{ id, title, status, origin, dueAt, completedAt, skillIds: string[] }[]} input.courses
 * @param {{ id, title, competency, runs, firstScore, bestScore, completedAt }[]} input.challenges
 * @param {number} input.challengesAssigned
 * @param {number} input.threshold
 * @param {number} [input.now]
 */
export function buildPersonJourney({ person, exams, skills, courses, challenges, challengesAssigned = 0, threshold, now = Date.now() }) {
  const history = [...exams].sort((a, b) => a.version - b.version);
  const overall = exam => percent(exam.correct, exam.total);
  const first = history[0] || null;
  const latest = history.length > 1 ? history.at(-1) : null;

  // Competencias que la persona trabajó: por curso completado o desafío terminado.
  const skillIdByName = new Map([...skills].map(([id, skill]) => [normalizeCompetency(skill.name), id]));
  const entries = new Map();
  const entryFor = (key, fallback) => {
    if (!entries.has(key)) entries.set(key, { id: key, name: fallback.name, area: fallback.area || 'General', measurements: [], courses: [], challenges: [] });
    return entries.get(key);
  };
  for (const exam of history) {
    for (const [skillId, result] of Object.entries(exam.skills || {})) {
      const score = percent(result.correct, result.total);
      if (score === null) continue;
      entryFor(skillId, skills.get(skillId) || { name: 'Competencia' }).measurements.push({ date: exam.date, score });
    }
  }
  for (const course of courses) {
    if (course.status !== 'completed') continue;
    for (const skillId of course.skillIds || []) entryFor(skillId, skills.get(skillId) || { name: 'Competencia' }).courses.push({ title: course.title, completedAt: course.completedAt });
  }
  for (const challenge of challenges) {
    if (!challenge.completedAt) continue;
    const key = skillIdByName.get(normalizeCompetency(challenge.competency)) || `competencia:${normalizeCompetency(challenge.competency)}`;
    entryFor(key, skills.get(key) || { name: challenge.competency }).challenges.push({ title: challenge.title, completedAt: challenge.completedAt, firstScore: challenge.firstScore, bestScore: challenge.bestScore });
  }

  const competencies = [...entries.values()].map(entry => {
    const before = entry.measurements[0] || null;
    const after = entry.measurements.length > 1 ? entry.measurements.at(-1) : null;
    const activities = [...entry.courses, ...entry.challenges];
    const worked = activities.length > 0;
    const workedBetween = Boolean(before && after && activities.some(activity => between(activity.completedAt, before.date, after.date)));
    const change = before && after ? after.score - before.score : null;
    const verdict = !before ? 'not-measured' : !after ? 'one-measurement' : change > 0 ? 'improved' : change < 0 ? 'declined' : 'same';
    return {
      id: entry.id, name: entry.name, area: entry.area,
      before: before?.score ?? null, beforeDate: before?.date ?? null,
      after: after?.score ?? null, afterDate: after?.date ?? null,
      change, verdict, worked, workedBetween,
      belowThreshold: (after ?? before)?.score < threshold,
      courses: entry.courses.map(course => course.title),
      challenges: entry.challenges.map(challenge => challenge.title),
    };
  }).sort((a, b) => Number(b.worked) - Number(a.worked) || Number(b.workedBetween) - Number(a.workedBetween) || byName(a.name, b.name));

  const measuredWorked = competencies.filter(item => item.workedBetween);
  const started = challenges.filter(challenge => challenge.runs > 0 || challenge.completedAt);
  const done = challenges.filter(challenge => challenge.completedAt);

  return {
    person: { id: person.id, name: person.name, cargo: person.cargo || null },
    threshold,
    activity: {
      courses: {
        total: courses.length,
        completed: courses.filter(course => course.status === 'completed').length,
        inProgress: courses.filter(course => course.status === 'in_progress').length,
        overdue: courses.filter(course => course.overdue).length,
        items: [...courses].sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') || byName(a.title, b.title)),
      },
      challenges: {
        assigned: challengesAssigned,
        started: started.length,
        completed: done.length,
        averageFirst: mean(done.map(challenge => challenge.firstScore).filter(Number.isFinite)),
        averageBest: mean(done.map(challenge => challenge.bestScore).filter(Number.isFinite)),
        items: [...challenges].sort((a, b) => time(b.completedAt || 0) - time(a.completedAt || 0) || byName(a.title, b.title)),
      },
    },
    diagnostics: {
      count: history.length,
      first: first ? { date: first.date, overall: overall(first) } : null,
      latest: latest ? { date: latest.date, overall: overall(latest) } : null,
      change: first && latest && overall(first) !== null && overall(latest) !== null ? overall(latest) - overall(first) : null,
    },
    competencies,
    summary: {
      worked: competencies.filter(item => item.worked).length,
      measuredWorked: measuredWorked.length,
      improvedWorked: measuredWorked.filter(item => item.verdict === 'improved').length,
      declinedWorked: measuredWorked.filter(item => item.verdict === 'declined').length,
    },
    generatedAt: new Date(now).toISOString(),
  };
}
