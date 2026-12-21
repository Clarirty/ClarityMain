import test from 'node:test';
import assert from 'node:assert/strict';
import { courseSchema } from '../validations/course.js';

const base = { title: 'Curso', description: 'Breve' };
const fails = (extra, text) => {
  const result = courseSchema.safeParse({ ...base, ...extra });
  assert.equal(result.success, false);
  if (text) assert.match(result.error.issues[0].message, text);
};

test('nivel, versión y duración se validan igual que las columnas de la base', () => {
  assert.equal(courseSchema.safeParse({ ...base, level: 'beginner', version: '1.2', duration_hours: 12.5 }).success, true);
  assert.equal(courseSchema.safeParse({ ...base, level: '', version: null, duration_hours: null }).success, true);
  fails({ level: 'expert' });
  fails({ version: '1'.repeat(21) }, /20 caracteres/);
  fails({ duration_hours: -1 }, /negativa/);
  fails({ duration_hours: 10000 }, /9999.99/);
  fails({ duration_hours: 'mucho' });
});

test('una duración como texto numérico se acepta y queda como número', () => {
  const parsed = courseSchema.parse({ ...base, duration_hours: '3.5' });
  assert.equal(parsed.duration_hours, 3.5);
});

test('los campos que no se validan aquí siguen pasando', () => {
  assert.equal(courseSchema.parse({ ...base, algo_mas: 1 }).algo_mas, 1);
});
