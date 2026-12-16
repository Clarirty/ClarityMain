/**
 * El curso tal como lo recibe quien lo estudia: los quizzes van sin las respuestas correctas (ni su
 * explicación). La calificación la hace el servidor (learningProgressService.submitQuiz); si las respuestas
 * viajaran en el curso, cualquiera podría leerlas en la pestaña de red del navegador.
 */
const ANSWER_FIELDS = ['correctIndex', 'correct_index', 'rationale', 'explanation'];

const withoutAnswers = question => Object.fromEntries(Object.entries(question || {}).filter(([key]) => !ANSWER_FIELDS.includes(key)));

export function hideQuizAnswers(blocks) {
  if (!Array.isArray(blocks)) return blocks;
  return blocks.map(block => (block?.type === 'quiz' && Array.isArray(block.data?.questions)
    ? { ...block, data: { ...block.data, questions: block.data.questions.map(withoutAnswers) } }
    : block));
}
