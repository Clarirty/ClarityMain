/**
 * Calificación del examen diagnóstico. Es el servidor quien califica: la
 * trabajadora solo envía los índices que eligió.
 */
function incomplete(message) {
  return Object.assign(new Error(message), { code: 'INCOMPLETE_ANSWERS', status: 400 });
}

export function gradeSubmission(questions, answers) {
  const byId = new Map(questions.map(question => [question.id, question]));
  const chosen = new Map();

  for (const answer of answers) {
    const question = byId.get(answer.question_id);
    if (!question) throw incomplete('Hay una respuesta que no corresponde a este examen.');
    if (chosen.has(question.id)) throw incomplete('Hay una pregunta respondida más de una vez.');
    if (!Number.isInteger(answer.answer_index) || answer.answer_index < 0 || answer.answer_index >= question.options.length) {
      throw incomplete('Hay una respuesta fuera de las opciones disponibles.');
    }
    chosen.set(question.id, answer.answer_index);
  }
  if (chosen.size !== questions.length) throw incomplete('Responde todas las preguntas antes de enviar el examen.');

  const skills = new Map();
  const perQuestion = questions.map(question => {
    const answer_index = chosen.get(question.id);
    const is_correct = answer_index === question.correct_index;
    const skill = skills.get(question.skill_id) || { skill_id: question.skill_id, skill_name: question.skill_name, correct: 0, total: 0 };
    skill.total += 1;
    if (is_correct) skill.correct += 1;
    skills.set(question.skill_id, skill);
    return { question_id: question.id, answer_index, is_correct };
  });

  const correct = perQuestion.filter(item => item.is_correct).length;
  const total = questions.length;
  return { correct, total, percentage: total ? Math.round((correct / total) * 100) : 0, bySkill: [...skills.values()], perQuestion };
}
