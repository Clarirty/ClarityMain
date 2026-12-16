import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, validateChallenge } from '../services/challenges/challengeCatalog.js';
import { decisionsEngine, validateDecisions } from '../services/challenges/engines/decisions.js';

const sheetChallenge = CHALLENGES.get('las-facturas-del-mes');
const boardChallenge = CHALLENGES.get('el-sprint-del-cierre');

const play = (definition, options) => {
  let state = decisionsEngine.initialState();
  options.forEach((option, step) => {
    const outcome = decisionsEngine.answer(definition, state, { step, option });
    assert.equal(outcome.error, undefined, `paso ${step}: ${outcome.error}`);
    state = outcome.state;
  });
  return state;
};
const bestOf = definition => definition.decisions.steps.map(step => step.options.find(option => option.grade === 'best').id);

test('todos los desafíos del catálogo son válidos y cada paso tiene una sola mejor opción', () => {
  for (const definition of CHALLENGES.values()) assert.deepEqual(validateChallenge(definition), [], definition.id);
});

test('antes de responder no se revela la calidad de ninguna opción ni sus cambios', () => {
  const view = decisionsEngine.view(sheetChallenge, decisionsEngine.initialState());
  const text = JSON.stringify(view.current);
  assert.equal(view.current.step, 0);
  assert.deepEqual(view.current.marks, ['C2']);
  assert.ok(!text.includes('grade') && !text.includes('feedback') && !text.includes('patch'));
  assert.deepEqual(Object.keys(view.current.options[0]).sort(), ['id', 'text']);
  assert.equal(view.workspace.rows[0][2].value, '');
});

test('la hoja muestra el efecto de la última decisión y, si fue un error, la versión corregida para seguir', () => {
  const wrong = decisionsEngine.view(sheetChallenge, play(sheetChallenge, ['a']));
  assert.equal(wrong.answered[0].grade, 'bad');
  assert.equal(wrong.answered[0].best, '=B2*19%');
  assert.equal(wrong.workspace.rows[0][2].value, '22.800.000');
  assert.equal(wrong.corrected_workspace.rows[0][2].value, '228.000');

  // En el paso siguiente, el error anterior ya quedó corregido.
  const next = decisionsEngine.view(sheetChallenge, play(sheetChallenge, ['a', 'c']));
  assert.equal(next.workspace.rows[0][2].value, '228.000');
  assert.equal(next.workspace.rows[0][3].value, '1.428.000');
  assert.equal(next.corrected_workspace, null);
  assert.equal(next.answered[1].best, null);
});

test('el puntaje: la mejor vale 1, la aceptable media y el error 0', () => {
  const steps = sheetChallenge.decisions.steps.length;
  const perfect = play(sheetChallenge, bestOf(sheetChallenge));
  assert.equal(decisionsEngine.score(sheetChallenge, perfect), 100);
  assert.equal(decisionsEngine.view(sheetChallenge, perfect).result.outcome.label, sheetChallenge.decisions.outcomes.high.label);

  const okFirst = bestOf(sheetChallenge).map((id, index) => (index === 0 ? 'c' : id));
  assert.equal(decisionsEngine.score(sheetChallenge, play(sheetChallenge, okFirst)), Math.round(((steps - 0.5) / steps) * 100));
});

test('el tablero aplica tarjetas nuevas, movimientos y marcas', () => {
  const view = decisionsEngine.view(boardChallenge, play(boardChallenge, ['b']));
  const card = id => view.workspace.cards.find(item => item.id === id);
  assert.equal(card('cont-110').column, 'todo');
  assert.equal(card('cont-103').column, 'backlog');
  assert.deepEqual(view.answered[0].marks, ['cont-110', 'cont-103']);
  assert.equal(view.workspace.columns.find(column => column.id === 'doing').limit, 3);
});

test('rechaza pasos fuera de orden, opciones que no existen y respuestas tras terminar', () => {
  const state = decisionsEngine.initialState();
  assert.equal(decisionsEngine.answer(sheetChallenge, state, { step: 1, option: 'a' }).error, 'DECISIONS_STEP_MISMATCH');
  assert.equal(decisionsEngine.answer(sheetChallenge, state, { step: 0, option: 'z' }).error, 'DECISIONS_OPTION_INVALID');
  const done = play(sheetChallenge, bestOf(sheetChallenge));
  assert.equal(decisionsEngine.answer(sheetChallenge, done, { step: done.picks.length, option: 'a' }).error, 'DECISIONS_FINISHED');
});

test('la validación detecta celdas fuera de la hoja, columnas inexistentes y pasos sin mejor opción', () => {
  const base = structuredClone(sheetChallenge.decisions);
  base.steps[0].options[1].patch = { cells: { Z9: '1' } };
  assert.ok(validateDecisions(base).some(error => error.includes('Z9')));

  const noBest = structuredClone(sheetChallenge.decisions);
  noBest.steps[0].options.forEach(option => { option.grade = 'ok'; });
  assert.ok(validateDecisions(noBest).some(error => error.includes('"best"')));

  const board = structuredClone(boardChallenge.decisions);
  board.steps[0].options[1].patch = { move: [{ card: 'cont-101', column: 'nope' }] };
  assert.ok(validateDecisions(board).some(error => error.includes('move')));
});
