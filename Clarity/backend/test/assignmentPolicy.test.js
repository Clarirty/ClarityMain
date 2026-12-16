import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExamQuestions, eligibility, pickVariant, seededRandom, shuffled } from '../services/diagnostic/assignment/assignmentPolicy.js';

const person = (overrides = {}) => ({ id: 'u1', company_id: 'c1', status: 'active', role: 'Usuario', cargo: 'Contador', cargo_status: 'confirmed', ...overrides });

test('recibe examen quien está activo, con empresa y con el cargo confirmado', () => {
  assert.deepEqual(eligibility(person()), { ok: true });
});

test('no recibe quien no tiene empresa, está inactivo, es del equipo de Clarity o no confirmó su cargo', () => {
  assert.deepEqual(eligibility(null), { ok: false, reason: 'no_user' });
  assert.deepEqual(eligibility(person({ company_id: null })), { ok: false, reason: 'no_company' });
  assert.deepEqual(eligibility(person({ status: 'inactive' })), { ok: false, reason: 'inactive' });
  assert.deepEqual(eligibility(person({ role: 'Developer' })), { ok: false, reason: 'role_not_allowed' });
  assert.deepEqual(eligibility(person({ cargo_status: 'pending' })), { ok: false, reason: 'cargo_not_confirmed' });
  assert.deepEqual(eligibility(person({ cargo_status: 'mismatch' })), { ok: false, reason: 'cargo_not_confirmed' });
  assert.deepEqual(eligibility(person({ cargo: '   ' })), { ok: false, reason: 'no_cargo' });
  assert.deepEqual(eligibility(person({ cargo: null })), { ok: false, reason: 'no_cargo' });
});

test('el administrador solo recibe examen si su empresa habilitó que se capaciten', () => {
  assert.deepEqual(eligibility(person({ role: 'Admin' })), { ok: false, reason: 'admin_not_training' });
  assert.deepEqual(eligibility(person({ role: 'Admin' }), { adminsTrained: true }), { ok: true });
});

test('se elige la variante con menos exámenes entregados y, si empatan, la de número menor', () => {
  const variants = [{ id: 'v2', variant_no: 2 }, { id: 'v1', variant_no: 1 }];
  assert.equal(pickVariant(variants, new Map()).id, 'v1');
  assert.equal(pickVariant(variants, new Map([['v1', 3], ['v2', 2]])).id, 'v2');
  assert.equal(pickVariant(variants, new Map([['v1', 2], ['v2', 2]])).id, 'v1');
  assert.equal(pickVariant([], new Map()), null);
});

test('el reparto entre variantes se mantiene parejo al asignar de a una', () => {
  const variants = [{ id: 'v1', variant_no: 1 }, { id: 'v2', variant_no: 2 }];
  const counts = new Map();
  const picked = [];
  for (let i = 0; i < 7; i += 1) { const variant = pickVariant(variants, counts); picked.push(variant.id); counts.set(variant.id, (counts.get(variant.id) ?? 0) + 1); }
  assert.deepEqual(picked, ['v1', 'v2', 'v1', 'v2', 'v1', 'v2', 'v1']);
});

test('la misma semilla da siempre el mismo orden y semillas distintas dan órdenes distintos', () => {
  const list = Array.from({ length: 20 }, (_unused, index) => index);
  assert.deepEqual(shuffled(list, seededRandom('semilla-1')), shuffled(list, seededRandom('semilla-1')));
  assert.notDeepEqual(shuffled(list, seededRandom('semilla-1')), shuffled(list, seededRandom('semilla-2')));
  assert.deepEqual([...shuffled(list, seededRandom('x'))].sort((a, b) => a - b), list, 'no se pierde ni se repite nada');
  assert.deepEqual(list, Array.from({ length: 20 }, (_unused, index) => index), 'no modifica la lista original');
});

const bankQuestion = (id, skill, correct = 1, extra = {}) => ({ id, skill_id: skill, question_text: `Pregunta ${id}`, options: ['uno', 'dos', 'tres', 'cuatro'], correct_index: correct, rationale: 'porque sí', facet: 'faceta', difficulty: 'basica', retired_at: null, ...extra });

test('las preguntas del examen salen de las del banco: mismas preguntas, orden y opciones mezclados, y la correcta sigue siendo la correcta', () => {
  const bank = Array.from({ length: 9 }, (_unused, index) => bankQuestion(`q${index}`, `s${index % 3}`, index % 4));
  const rows = buildExamQuestions(bank, 'seed-A');

  assert.equal(rows.length, 9);
  assert.deepEqual(rows.map((row) => row.order_index), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(rows.map((row) => row.bank_question_id).sort(), bank.map((question) => question.id).sort());
  for (const row of rows) {
    const original = bank.find((question) => question.id === row.bank_question_id);
    assert.deepEqual([...row.options].sort(), [...original.options].sort());
    assert.equal(row.options[row.correct_index], original.options[original.correct_index], 'la opción correcta es la misma de antes');
    assert.equal(row.question_text, original.question_text);
    assert.deepEqual([row.skill_id, row.facet, row.difficulty, row.rationale], [original.skill_id, 'faceta', 'basica', 'porque sí']);
  }
  assert.notDeepEqual(rows.map((row) => row.bank_question_id), bank.map((question) => question.id), 'el orden cambió');
});

test('dos personas con semillas distintas reciben el mismo examen en distinto orden; con la misma semilla, idéntico', () => {
  const bank = Array.from({ length: 9 }, (_unused, index) => bankQuestion(`q${index}`, 's1', index % 4));
  const a = buildExamQuestions(bank, 'ana');
  const b = buildExamQuestions(bank, 'luis');
  assert.notDeepEqual(a.map((row) => row.bank_question_id), b.map((row) => row.bank_question_id));
  assert.deepEqual(buildExamQuestions(bank, 'ana'), a);
});

test('las preguntas retiradas del banco no se copian al examen', () => {
  const bank = [bankQuestion('q1', 's1'), bankQuestion('q2', 's1', 0, { retired_at: '2026-06-01T00:00:00Z' }), bankQuestion('q3', 's1')];
  assert.deepEqual(buildExamQuestions(bank, 'x').map((row) => row.bank_question_id).sort(), ['q1', 'q3']);
});

test('a lo largo de muchas semillas la respuesta correcta queda repartida entre las 4 posiciones (no se vuelve predecible)', () => {
  const bank = [bankQuestion('q1', 's1', 0)];
  const positions = new Set();
  for (let i = 0; i < 60; i += 1) positions.add(buildExamQuestions(bank, `p${i}`)[0].correct_index);
  assert.equal(positions.size, 4);
});
