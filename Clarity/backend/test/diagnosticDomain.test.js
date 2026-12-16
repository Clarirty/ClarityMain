import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeSubmission } from '../services/diagnostic/diagnosticGrading.js';
import { MAX_VERSIONS, planRetention } from '../services/diagnostic/diagnosticRetention.js';
import { buildVersionReportMarkdown } from '../services/diagnostic/diagnosticReport.js';
import { buildAdaptiveHistory } from '../services/diagnostic/diagnosticHistory.js';

const questions = [
  { id: 'q1', skill_id: 'a', skill_name: 'Comunicación', options: ['x', 'y', 'z', 'w'], correct_index: 1 },
  { id: 'q2', skill_id: 'a', skill_name: 'Comunicación', options: ['x', 'y', 'z', 'w'], correct_index: 0 },
  { id: 'q3', skill_id: 'b', skill_name: 'Análisis', options: ['x', 'y', 'z', 'w'], correct_index: 3 },
];

test('gradeSubmission cuenta aciertos por competencia y porcentaje redondeado', () => {
  const result = gradeSubmission(questions, [
    { question_id: 'q1', answer_index: 1 }, { question_id: 'q2', answer_index: 2 }, { question_id: 'q3', answer_index: 3 },
  ]);
  assert.equal(result.correct, 2);
  assert.equal(result.total, 3);
  assert.equal(result.percentage, 67);
  assert.deepEqual(result.bySkill, [
    { skill_id: 'a', skill_name: 'Comunicación', correct: 1, total: 2 },
    { skill_id: 'b', skill_name: 'Análisis', correct: 1, total: 1 },
  ]);
  assert.deepEqual(result.perQuestion.map(item => item.is_correct), [true, false, true]);
});

for (const [name, answers] of [
  ['falta una respuesta', [{ question_id: 'q1', answer_index: 1 }, { question_id: 'q2', answer_index: 0 }]],
  ['un índice fuera de rango', [{ question_id: 'q1', answer_index: 4 }, { question_id: 'q2', answer_index: 0 }, { question_id: 'q3', answer_index: 3 }]],
  ['un índice que no es entero', [{ question_id: 'q1', answer_index: 'b' }, { question_id: 'q2', answer_index: 0 }, { question_id: 'q3', answer_index: 3 }]],
  ['una pregunta que no pertenece al examen', [{ question_id: 'q1', answer_index: 1 }, { question_id: 'q2', answer_index: 0 }, { question_id: 'q3', answer_index: 3 }, { question_id: 'ajena', answer_index: 0 }]],
  ['una pregunta respondida dos veces', [{ question_id: 'q1', answer_index: 1 }, { question_id: 'q1', answer_index: 0 }, { question_id: 'q2', answer_index: 0 }, { question_id: 'q3', answer_index: 3 }]],
]) {
  test(`gradeSubmission rechaza ${name}`, () => {
    assert.throws(() => gradeSubmission(questions, answers), error => error.code === 'INCOMPLETE_ANSWERS');
  });
}

test('planRetention con 2 versiones no pide confirmación', () => {
  assert.equal(MAX_VERSIONS, 3);
  assert.deepEqual(planRetention([{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }]), { toDelete: [], requiresConfirmation: false });
});

test('planRetention con 3 versiones marca la más antigua y pide confirmación', () => {
  const plan = planRetention([{ id: 'v3', version: 3 }, { id: 'v1', version: 1 }, { id: 'v2', version: 2 }]);
  assert.deepEqual(plan.toDelete, [{ id: 'v1', version: 1 }]);
  assert.equal(plan.requiresConfirmation, true);
});

test('planRetention con 5 versiones antiguas borra las necesarias hasta dejar 2', () => {
  const existing = [1, 2, 3, 4, 5].map(version => ({ id: `v${version}`, version }));
  assert.deepEqual(planRetention(existing).toDelete.map(item => item.version), [1, 2, 3]);
});

const person = { full_name: 'Ana Pérez', email: 'ana@empresa.com', company: 'ClarityLearning' };
const reportQuestions = [
  { skill_name: 'Comunicación', question: 'P1 que acertó', options: ['a', 'b', 'c', 'd'], correct_index: 1, answer_index: 1, is_correct: true, rationale: 'Porque sí 1' },
  { skill_name: 'Comunicación', question: 'P2 que falló', options: ['a', 'b', 'c', 'd'], correct_index: 2, answer_index: 0, is_correct: false, rationale: 'Porque la C aclara el alcance' },
];

test('el informe de una versión respondida trae puntaje, competencias y solo las falladas', () => {
  const markdown = buildVersionReportMarkdown({
    person, jobTitle: 'Analista de Datos', version: 2, createdAt: '2026-09-14T10:00:00Z', completedAt: '2026-09-15T10:00:00Z',
    result: { correct: 1, total: 2, percentage: 50, bySkill: [{ skill_id: 'a', skill_name: 'Comunicación', correct: 1, total: 2 }] },
    questions: reportQuestions,
  });
  assert.match(markdown, /Versión 2/);
  assert.match(markdown, /Ana Pérez/);
  assert.match(markdown, /1 de 2 correctas \(50 %\)/);
  assert.match(markdown, /\| Comunicación \| 1 \| 2 \| 50 % \|/);
  assert.match(markdown, /P2 que falló/);
  assert.match(markdown, /Su respuesta: A\) a/);
  assert.match(markdown, /Respuesta correcta: C\) c/);
  assert.match(markdown, /Porque la C aclara el alcance/);
  assert.doesNotMatch(markdown, /P1 que acertó/);
});

test('el informe de una versión sin responder dice "Sin responder" y no inventa puntaje', () => {
  const markdown = buildVersionReportMarkdown({
    person, jobTitle: 'Analista de Datos', version: 3, createdAt: '2026-10-20T10:00:00Z', completedAt: null, result: null,
    questions: reportQuestions.map(question => ({ ...question, answer_index: null, is_correct: null })),
  });
  assert.match(markdown, /Sin responder/);
  assert.doesNotMatch(markdown, /\d+ de \d+ correctas/);
  assert.match(markdown, /P1 que acertó/);
});

const version = (number, completed, rows) => ({
  version: number, status: completed ? 'completed' : 'approved', completed_at: completed ? `2026-0${number}-15T00:00:00Z` : null,
  questions: rows.map(([skill_id, question_text, is_correct]) => ({ skill_id, question_text, is_correct })),
});

test('buildAdaptiveHistory clasifica por el último intento, lista los textos previos y los cursos por competencia', () => {
  const history = buildAdaptiveHistory({
    versions: [
      version(1, true, [['a', 'a1', false], ['a', 'a2', false], ['a', 'a3', true], ['b', 'b1', true], ['b', 'b2', true], ['b', 'b3', true], ['c', 'c1', true], ['c', 'c2', true], ['c', 'c3', false]]),
      version(2, false, [['a', 'a4', null], ['a', 'a5', null], ['a', 'a6', null]]),
    ],
    enrollments: [
      { title: 'Correos claros', status: 'completed', created_at: '2026-01-20T00:00:00Z', skill_ids: ['a'] },
      { title: 'Curso antiguo', status: 'completed', created_at: '2025-12-01T00:00:00Z', skill_ids: ['a'] },
    ],
    goal: 'Presentar un tablero',
  });
  assert.equal(history.nextVersion, 3);
  assert.equal(history.goal, 'Presentar un tablero');
  assert.equal(history.bySkill.a.status, 'weak');
  assert.deepEqual(history.bySkill.a.attempts, [{ version: 1, correct: 1, total: 3 }]);
  assert.deepEqual(history.bySkill.a.previousQuestions, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  assert.deepEqual(history.bySkill.a.courses, [{ title: 'Correos claros', status: 'completed' }]);
  assert.equal(history.bySkill.b.status, 'mastered');
  assert.equal(history.bySkill.c.status, 'developing');
});

test('una competencia solo en una versión sin responder queda untested', () => {
  const history = buildAdaptiveHistory({ versions: [version(1, false, [['z', 'z1', null]])], enrollments: [], goal: null });
  assert.equal(history.bySkill.z.status, 'untested');
  assert.deepEqual(history.bySkill.z.attempts, []);
  assert.deepEqual(history.bySkill.z.courses, []);
});

test('sin versiones devuelve nextVersion 1 y ningún historial', () => {
  assert.deepEqual(buildAdaptiveHistory({ versions: [], enrollments: [{ title: 'X', status: 'completed', created_at: '2026-01-01T00:00:00Z', skill_ids: ['a'] }], goal: null }), { nextVersion: 1, goal: null, bySkill: {} });
});
