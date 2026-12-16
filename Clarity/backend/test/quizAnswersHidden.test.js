import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hideQuizAnswers } from '../services/courses/quizAnswers.js';
import { createLearningService } from '../services/learningService.js';

const quiz = { id: 'q1', type: 'quiz', title: 'Quiz', data: { questions: [
  { question: '¿Cuál?', options: ['a', 'b'], correctIndex: 1, rationale: 'Porque sí', explanation: 'x', correct_index: 1 },
] } };
const text = { id: 't1', type: 'rich_text', data: { text: '<p>Hola</p>' } };

test('hideQuizAnswers quita la respuesta correcta y su explicación, y deja el resto igual', () => {
  const [clean, untouched] = hideQuizAnswers([quiz, text]);
  assert.deepEqual(clean.data.questions, [{ question: '¿Cuál?', options: ['a', 'b'] }]);
  assert.equal(clean.title, 'Quiz');
  assert.equal(untouched, text);
});

test('hideQuizAnswers no modifica el curso original y tolera contenido raro', () => {
  hideQuizAnswers([quiz]);
  assert.equal(quiz.data.questions[0].correctIndex, 1);
  assert.equal(hideQuizAnswers(null), null);
  assert.deepEqual(hideQuizAnswers([{ type: 'quiz', data: {} }, null]), [{ type: 'quiz', data: {} }, null]);
});

test('el curso que recibe la persona que estudia no trae respuestas ni datos internos', async () => {
  const row = {
    id: 'c1', title: 'Curso', status: 'published', content_blocks: [quiz, text],
    audience_company_ids: ['acme', 'otra-empresa'], created_by: 'autor', owner_company_id: 'acme', creation_key: 'k',
  };
  const query = { select: () => query, eq: () => query, or: () => query, maybeSingle: async () => ({ data: row, error: null }) };
  const companyQuery = { select: () => companyQuery, eq: () => companyQuery, maybeSingle: async () => ({ data: { id: 'acme', name: 'Empresa Azul' }, error: null }) };
  const course = await createLearningService({ from: table => table === 'companies' ? companyQuery : query }).readCourse({ id: 'u1', company_id: 'acme' }, 'c1');
  const serialized = JSON.stringify(course);
  assert.ok(!serialized.includes('correctIndex') && !serialized.includes('Porque sí'));
  assert.ok(!serialized.includes('otra-empresa') && !('created_by' in course) && !('owner_company_id' in course) && !('creation_key' in course));
  assert.equal(course.can_manage, false);
  assert.equal(course.company_name, 'Empresa Azul');
  assert.equal(course.content_blocks[0].data.questions[0].question, '¿Cuál?');
});
