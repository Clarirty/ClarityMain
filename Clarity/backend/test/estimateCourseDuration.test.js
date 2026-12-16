import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCourseHours, formatCourseHours } from '../../src/features/courses/utils/estimateCourseDuration.js';

const text = words => ({ type: 'rich_text', data: { text: `<p>${Array(words).fill('palabra').join(' ')}</p>` } });
const video = url => ({ type: 'video', data: { url } });
const quiz = count => ({ type: 'quiz', data: { questions: Array.from({ length: count }, () => ({ question: '¿Qué?', options: ['a', 'b'], correctIndex: 0 })) } });

test('un curso sin contenido no tiene duración estimada', () => {
  assert.equal(estimateCourseHours([]), 0);
  assert.equal(estimateCourseHours([text(0), video(''), quiz(0)]), 0);
});

test('cualquier contenido cuenta al menos media hora', () => {
  assert.equal(estimateCourseHours([text(50)]), 0.5);
});

test('suma lectura, videos y preguntas y redondea a medias horas', () => {
  // 1200 palabras = 6 min + 3 videos = 30 min + 24 preguntas = 24 min → 60 min
  assert.equal(estimateCourseHours([text(1200), video('https://youtu.be/x'), video('https://youtu.be/y'), video('https://youtu.be/z'), quiz(24)]), 1);
});

test('el HTML del editor no suma palabras', () => {
  const html = { type: 'rich_text', data: { text: `<h2 class="x">${'a '.repeat(12000)}</h2><p>&nbsp;</p>` } };
  assert.equal(estimateCourseHours([html]), 1);
});

test('formatea en español', () => {
  assert.equal(formatCourseHours(1.5), '1,5 horas');
  assert.equal(formatCourseHours(1), '1 hora');
  assert.equal(formatCourseHours(0), 'Se calcula al agregar contenido');
});
