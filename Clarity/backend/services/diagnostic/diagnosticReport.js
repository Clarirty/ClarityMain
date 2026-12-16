const formatDate = value => (value ? new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null);
const letter = index => String.fromCharCode(65 + index);
const answerLine = (label, options, index) => `- ${label}: ${Number.isInteger(index) ? `${letter(index)}) ${options[index]}` : 'Sin respuesta'}`;

function questionBlock(question, number) {
  return [
    `### ${number}. ${question.skill_name}`,
    '',
    question.question,
    '',
    ...(Number.isInteger(question.answer_index) ? [answerLine('Su respuesta', question.options, question.answer_index)] : []),
    answerLine('Respuesta correcta', question.options, question.correct_index),
    ...(question.rationale ? [`- Por qué: ${question.rationale}`] : []),
    '',
  ].join('\n');
}

/**
 * Informe breve de una versión del examen, para conservarlo antes de que la
 * retención la borre. Solo incluye las preguntas falladas cuando hay resultado.
 */
export function buildVersionReportMarkdown({ person, jobTitle, version, createdAt, completedAt, result, questions }) {
  const lines = [
    `# Informe del examen diagnóstico. Versión ${version}`,
    '',
    `- Persona: ${person.full_name}${person.email ? ` (${person.email})` : ''}`,
    ...(person.company ? [`- Empresa: ${person.company}`] : []),
    `- Cargo: ${jobTitle}`,
    `- Versión: ${version}`,
    `- Creada: ${formatDate(createdAt)}`,
    `- Respondida: ${formatDate(completedAt) || 'Sin responder'}`,
    '',
    '## Resultado',
    '',
  ];

  if (!result) {
    lines.push('Sin responder. Estas son las preguntas de la versión con su respuesta correcta.', '', '## Preguntas', '');
    questions.forEach((question, index) => lines.push(questionBlock(question, index + 1)));
    return lines.join('\n');
  }

  lines.push(
    `**${result.correct} de ${result.total} correctas (${result.percentage} %)**`,
    '',
    '| Competencia | Correctas | Total | Porcentaje |',
    '| --- | --- | --- | --- |',
    ...result.bySkill.map(skill => `| ${skill.skill_name} | ${skill.correct} | ${skill.total} | ${skill.total ? Math.round((skill.correct / skill.total) * 100) : 0} % |`),
    '',
  );

  const failed = questions.filter(question => question.is_correct === false);
  lines.push('## Preguntas falladas', '');
  if (!failed.length) lines.push('No hubo preguntas falladas.', '');
  failed.forEach((question, index) => lines.push(questionBlock(question, index + 1)));
  return lines.join('\n');
}
