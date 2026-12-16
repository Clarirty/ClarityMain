/**
 * Resume lo ocurrido en las versiones anteriores del examen de una persona
 * para que el prompt de la siguiente pueda comprobar si aprendió: qué falló,
 * qué cursos hizo desde entonces y qué preguntas no debe repetir.
 */
function statusFromLastAttempt(attempts) {
  const last = attempts[attempts.length - 1];
  if (!last) return 'untested';
  const percentage = (last.correct / last.total) * 100;
  if (percentage < 50) return 'weak';
  if (percentage < 80) return 'developing';
  return 'mastered';
}

export function buildAdaptiveHistory({ versions, enrollments, goal }) {
  const ordered = [...versions].sort((a, b) => a.version - b.version);
  const nextVersion = ordered.length ? ordered[ordered.length - 1].version + 1 : 1;
  const completed = ordered.filter(version => version.completed_at);
  const lastCompletedAt = completed.length ? completed[completed.length - 1].completed_at : null;

  const bySkill = {};
  const entry = skillId => (bySkill[skillId] ||= { status: 'untested', attempts: [], previousQuestions: [], courses: [] });

  for (const version of ordered) {
    const tally = {};
    for (const question of version.questions) {
      entry(question.skill_id).previousQuestions.push(question.question_text);
      if (version.completed_at) {
        const counts = (tally[question.skill_id] ||= { correct: 0, total: 0 });
        counts.total += 1;
        if (question.is_correct) counts.correct += 1;
      }
    }
    for (const [skillId, counts] of Object.entries(tally)) entry(skillId).attempts.push({ version: version.version, ...counts });
  }

  for (const skillId of Object.keys(bySkill)) bySkill[skillId].status = statusFromLastAttempt(bySkill[skillId].attempts);

  if (lastCompletedAt) {
    for (const enrollment of enrollments) {
      if (Date.parse(enrollment.created_at) < Date.parse(lastCompletedAt)) continue;
      for (const skillId of enrollment.skill_ids || []) {
        if (bySkill[skillId]) bySkill[skillId].courses.push({ title: enrollment.title, status: enrollment.status });
      }
    }
  }

  return { nextVersion, goal: goal ?? null, bySkill };
}
