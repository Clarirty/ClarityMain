import test from 'node:test';
import assert from 'node:assert/strict';
import { courseSchema } from '../validations/course.js';

// El formulario y el esquema de empresa ya limitaban el título a 100; el del equipo aceptaba 200.
test('el título del curso admite hasta 100 caracteres en el esquema del equipo', () => {
  assert.equal(courseSchema.safeParse({ title: 'a'.repeat(100) }).success, true);
  const long = courseSchema.safeParse({ title: 'a'.repeat(101) });
  assert.equal(long.success, false);
  assert.match(long.error.issues[0].message, /100 caracteres/);
});
