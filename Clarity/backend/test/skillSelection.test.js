import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SKILLS_PER_EXAM, capSkillSelection } from '../services/diagnostic/skillSelection.js';

const categories = ['Metodologías', 'Cognitivas', 'Blandas', 'Técnicas y Digitales', 'Gestión'];
const skill = (n, categoryName) => ({ id: `s${n}`, categoryName });
// 3 competencias por categoría = 15
const many = categories.flatMap((category, c) => [0, 1, 2].map(k => skill(c * 3 + k, category)));

test('el máximo de competencias por examen es 9', () => {
  assert.equal(MAX_SKILLS_PER_EXAM, 9);
});

test('con 15 competencias devuelve 9, sin repetir y con todas las categorías presentes', () => {
  const ids = capSkillSelection(many);
  assert.equal(ids.length, 9);
  assert.equal(new Set(ids).size, 9);
  const covered = new Set(ids.map(id => many.find(item => item.id === id).categoryName));
  assert.equal(covered.size, categories.length);
});

test('reparte por categorías respetando el orden de prioridad dentro de cada una', () => {
  const ids = capSkillSelection(many);
  // Primera vuelta: la primera de cada categoría; segunda vuelta: la segunda de las primeras 4 categorías.
  assert.deepEqual(ids, ['s0', 's3', 's6', 's9', 's12', 's1', 's4', 's7', 's10']);
});

test('con 9 o menos competencias no cambia nada', () => {
  const few = many.slice(0, 7);
  assert.deepEqual(capSkillSelection(few), few.map(item => item.id));
});

test('elimina duplicados y tolera competencias sin categoría', () => {
  const ids = capSkillSelection([skill(1, undefined), skill(1, undefined), skill(2, null), ...many.slice(0, 10)]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length <= 9);
});

test('acepta un máximo distinto', () => {
  assert.equal(capSkillSelection(many, 4).length, 4);
});
