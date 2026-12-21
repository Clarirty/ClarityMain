import test from 'node:test';
import assert from 'node:assert/strict';
import { courseSchema, courseContentSchema } from '../validations/course.js';

const quiz = (question) => ({ type: 'quiz', data: { questions: [question] } });
const ok = (blocks) => courseContentSchema.safeParse({ content_blocks: blocks }).success;

test('un quiz válido pasa y conserva los campos extra del bloque', () => {
  const parsed = courseContentSchema.parse({ content_blocks: [{ ...quiz({ question: '¿?', options: ['a', 'b'], correctIndex: 1 }), extra: 'se conserva' }] });
  assert.equal(parsed.content_blocks[0].extra, 'se conserva');
});

test('rechaza quizzes con respuesta correcta ausente, fuera de rango o sin opciones suficientes', () => {
  assert.equal(ok([quiz({ question: '¿?', options: ['a', 'b'] })]), false);
  assert.equal(ok([quiz({ question: '¿?', options: ['a', 'b'], correctIndex: 5 })]), false);
  assert.equal(ok([quiz({ question: '¿?', options: [], correctIndex: 0 })]), false);
  assert.equal(ok([quiz({ question: '¿?', options: ['a', 'b'], correctIndex: 'x' })]), false);
});

test('rechaza un video con un enlace que no es http(s), pero acepta el borrador sin enlace', () => {
  assert.equal(ok([{ type: 'video', data: { url: 'javascript:alert(1)' } }]), false);
  assert.equal(ok([{ type: 'video', data: { url: 'ftp://x.test/v.mp4' } }]), false);
  assert.equal(ok([{ type: 'video', data: { url: 'https://youtu.be/abc' } }]), true);
  assert.equal(ok([{ type: 'video', data: {} }]), true);
});

test('rechaza un bloque sin tipo conocido o una lectura sin texto', () => {
  assert.equal(ok([{ type: 'otro', data: {} }]), false);
  assert.equal(ok([{ type: 'rich_text', data: {} }]), false);
});

test('courseSchema aplica las mismas reglas a content_blocks', () => {
  const bad = courseSchema.safeParse({ title: 'T', content_blocks: [quiz({ question: '¿?', options: ['a', 'b'], correctIndex: 9 })] });
  assert.equal(bad.success, false);
});
