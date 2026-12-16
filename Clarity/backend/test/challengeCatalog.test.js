import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, CHALLENGES, validateChallenge } from '../services/challenges/challengeCatalog.js';
import { CHALLENGE_DEFINITIONS } from '../services/challenges/catalog/index.js';
import { sceneView, scoreScene, validateScene } from '../services/challenges/engines/scene.js';

const informe = CHALLENGES.get('el-informe-que-nunca-llega');
const clone = value => JSON.parse(JSON.stringify(value));
// Las elecciones que dan cada estilo en los tres pasos de "El informe que nunca llega".
const ASERTIVO = ['b', 'a', 'c'];
const PASIVO = ['c', 'b', 'a'];

test('cada desafío del catálogo está completo y su id es único', () => {
  assert.equal(CHALLENGES.size, CHALLENGE_DEFINITIONS.length);
  for (const definition of CHALLENGE_DEFINITIONS) assert.deepEqual(validateChallenge(definition), [], definition.id);
});

test('un id repetido o una definición incompleta frenan el catálogo con la lista de errores', () => {
  assert.throws(() => buildCatalog([informe, informe]), /repetido/);
  assert.throws(() => buildCatalog([{ ...clone(informe), title: '' }]), /Falta el título/);
  assert.throws(() => buildCatalog([{ ...clone(informe), engine: 'magia' }]), /motor "magia" no existe/);
});

test('la escena exige en cada paso una opción con el estilo buscado, ids únicos y estilos que existan', () => {
  const scene = clone(informe.scene);
  scene.steps[0].options = scene.steps[0].options.filter(option => option.style !== 'asertivo');
  scene.steps[1].options[1].id = scene.steps[1].options[0].id;
  scene.steps[2].options[0].style = 'sarcastico';
  const errors = validateScene(scene).join(' ');
  assert.match(errors, /Paso 1: ninguna opción tiene el estilo que se busca/);
  assert.match(errors, /Paso 2, opción 2: id vacío, inválido o repetido/);
  assert.match(errors, /Paso 3, opción 1: el estilo "sarcastico" no existe/);
});

test('al empezar, el navegador recibe solo el mensaje y el texto de las opciones: ni estilos ni reacciones', () => {
  const view = sceneView(informe.scene, []);
  assert.equal(view.transcript.length, 0);
  assert.deepEqual(Object.keys(view.current.options[0]).sort(), ['id', 'text']);
  const sent = JSON.stringify(view);
  for (const step of informe.scene.steps) {
    for (const option of step.options) assert.ok(!sent.includes(option.reply), `se filtró la reacción: ${option.reply}`);
  }
  for (const style of Object.values(informe.scene.styles)) assert.ok(!sent.includes(style.coach), 'se filtró un comentario del coach');
  assert.ok(!sent.includes(informe.scene.steps[1].message), 'se adelantó el mensaje del paso siguiente');
});

test('cada respuesta revela su reacción y el comentario del coach, y al final el estilo predominante', () => {
  const partial = sceneView(informe.scene, ['a']);
  assert.equal(partial.transcript[0].reply, informe.scene.steps[0].options[0].reply);
  assert.equal(partial.transcript[0].coach.tone, 'err');
  assert.equal(partial.current.step, 1);
  assert.equal(partial.result, null);

  const done = sceneView(informe.scene, ASERTIVO);
  assert.equal(done.current, null);
  assert.equal(done.result.score, 100);
  assert.equal(done.result.verdict.label, 'Asertivo');
  assert.deepEqual(done.result.counts.map(item => item.count), [3, 0, 0]);
});

test('el puntaje es el porcentaje de respuestas asertivas; sin mayoría el resultado es mixto', () => {
  assert.equal(scoreScene(informe.scene, PASIVO), 0);
  assert.equal(sceneView(informe.scene, PASIVO).result.verdict.label, 'Pasivo');
  const mixed = sceneView(informe.scene, ['a', 'a', 'a']); // agresivo, asertivo, pasivo
  assert.equal(mixed.result.score, 33);
  assert.equal(mixed.result.verdict.label, 'Mixto');
});
