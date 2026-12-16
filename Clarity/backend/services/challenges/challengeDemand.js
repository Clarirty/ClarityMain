import { THRESHOLD } from '../companyReport.js';
import { createSupabaseDiagnosticRepository } from '../diagnostic/diagnosticRepository.js';
import { INTENSIVE_PER_DAY, normalizeCompetency, practiceNeeds } from './dailyChallenges.js';

/**
 * El diagnóstico terminado más reciente de cada persona, con su resultado por competencia. Developer lo usa para ver
 * qué competencias piden desafíos.
 */
export const defaultLatestDiagnostics = async () => {
  const repo = createSupabaseDiagnosticRepository();
  const latest = new Map();
  for (const exam of await repo.listExams()) {
    if (!exam.completed_at) continue;
    const current = latest.get(exam.user_id);
    if (!current || exam.version > current.version) latest.set(exam.user_id, exam);
  }
  const exams = [...latest.values()];
  if (!exams.length) return [];
  const rows = await repo.listQuestionScores(exams.map(exam => exam.id));
  const names = new Map((await repo.listSkillNames([...new Set(rows.map(row => row.skill_id))])).map(skill => [skill.id, skill.skill]));
  const byExam = new Map();
  for (const row of rows) {
    if (!names.has(row.skill_id)) continue;
    const skills = byExam.get(row.exam_id) || new Map();
    const entry = skills.get(row.skill_id) || { skill_id: row.skill_id, skill_name: names.get(row.skill_id), correct: 0, total: 0 };
    entry.total += 1;
    if (row.is_correct) entry.correct += 1;
    skills.set(row.skill_id, entry);
    byExam.set(row.exam_id, skills);
  }
  return exams.map(exam => ({
    user_id: exam.user_id,
    percentage: exam.total_count ? Math.round((exam.correct_count / exam.total_count) * 100) : 0,
    bySkill: [...(byExam.get(exam.id)?.values() || [])],
  }));
};

/**
 * Qué competencias piden desafíos: las que quedaron por debajo de la meta en el diagnóstico más reciente de cada
 * persona (la misma regla con la que se priorizan sus desafíos), con cuántos hay publicados y cuántos listos sin
 * publicar. Una competencia queda cubierta con `target` publicados: así quien está en modo intensivo puede
 * practicar solo lo suyo. Primero las que faltan cubrir y, entre ellas, las que más gente necesita.
 */
export function competencyDemand(challenges, diagnostics) {
  const groups = new Map();
  for (const exam of diagnostics) {
    const weak = new Map(practiceNeeds([exam], THRESHOLD).weakCompetencies.map(name => [normalizeCompetency(name), name]));
    for (const [key, name] of weak) {
      const group = groups.get(key) || { competency: name, people: 0, published: 0, ready: 0 };
      group.people += 1;
      groups.set(key, group);
    }
  }
  for (const challenge of challenges) {
    const group = groups.get(normalizeCompetency(challenge.competency));
    if (!group) continue;
    if (challenge.visible) group.published += 1;
    else if (challenge.publication?.status !== 'retired') group.ready += 1;
  }
  const target = INTENSIVE_PER_DAY;
  const covered = group => group.published >= target;
  const competencies = [...groups.values()].sort((a, b) => (covered(a) - covered(b)) || (b.people - a.people) || a.competency.localeCompare(b.competency, 'es'));
  return { target, threshold: THRESHOLD, uncovered: competencies.filter(group => !covered(group)).length, competencies };
}
