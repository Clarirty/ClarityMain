import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES } from '../services/challenges/challengeCatalog.js';
import { createChallengeService } from '../services/challenges/challengeService.js';
import { memoryChallengeDb } from './helpers/memoryChallengeDb.js';

const ID = 'el-informe-que-nunca-llega';
const actor = { id: 'u1', company_id: 'c1' };
const developer = { id: 'dev1' };
const T0 = Date.parse('2026-11-30T15:00:00Z');

const DAY = '2026-11-30';
// Por defecto el desafío ya está asignado a las dos personas de las pruebas (lo normal tras abrir Desafíos).
const build = ({ published = true, catalog = CHALLENGES, assigned = true, latestDiagnostics = async () => [] } = {}) => {
  const db = memoryChallengeDb({ now: () => T0 });
  if (published) db.state.publications.push({ challenge_id: ID, status: 'published', version: CHALLENGES.get(ID).version, changed_at: new Date(T0).toISOString() });
  if (assigned) {
    for (const user_id of ['u1', 'u2']) db.state.assignments.push({ user_id, company_id: 'c1', day: DAY, slot: 0, challenge_id: ID, mode: 'routine', reason: {} });
  }
  return { db, service: createChallengeService(db, { catalog, now: () => T0, diagnosticResults: async () => [], latestDiagnostics }) };
};
const play = async (service, options) => {
  let result;
  for (const [step, option] of options.entries()) result = await service.answer(actor, ID, { step, option });
  return result;
};

test('la persona solo ve desafíos publicados en la versión que está en el código', async () => {
  const { db, service } = build();
  assert.deepEqual((await service.list(actor)).today.challenges.map(item => item.id), [ID]);
  assert.equal((await service.list(actor)).today.challenges[0].progress.status, 'new');

  db.state.publications[0].version = 99; // el código cambió y nadie publicó la versión nueva
  assert.deepEqual((await service.list(actor)).today.challenges, []);
  await assert.rejects(service.read(actor, ID), { status: 404, code: 'CHALLENGE_NOT_FOUND' });

  db.state.publications[0] = { ...db.state.publications[0], version: CHALLENGES.get(ID).version, status: 'retired' };
  assert.deepEqual((await service.list(actor)).today.challenges, []);
  await assert.rejects(service.answer(actor, ID, { step: 0, option: 'b' }), { status: 404 });
});

test('cada respuesta se corrige en el servidor y queda en el historial; al terminar se fijan los puntajes', async () => {
  const { db, service } = build();
  const first = await service.answer(actor, ID, { step: 0, option: 'a' });
  assert.equal(first.challenge.view.transcript[0].coach.label, 'Agresivo');
  assert.equal(first.challenge.progress.status, 'in_progress');
  assert.deepEqual(db.state.events.map(event => event.kind), ['answer']);
  assert.deepEqual(db.state.events[0].payload, { step: 0, option: 'a', style: 'agresivo' });

  const done = await service.answer(actor, ID, { step: 1, option: 'a' });
  assert.equal(done.challenge.view.current.step, 2);
  const finished = await service.answer(actor, ID, { step: 2, option: 'c' });
  assert.equal(finished.challenge.progress.status, 'completed');
  assert.equal(finished.challenge.progress.first_score, 67);
  assert.equal(finished.challenge.progress.best_score, 67);
  assert.equal(finished.challenge.progress.completed_at, new Date(T0).toISOString());
  assert.deepEqual(db.state.events.map(event => event.kind), ['answer', 'answer', 'answer', 'complete']);
  assert.deepEqual(db.state.events.at(-1).payload, { run: 1, score: 67 });
});

test('no se puede reiniciar a medias: el primer intento cuenta completo', async () => {
  const { service } = build();
  await service.answer(actor, ID, { step: 0, option: 'c' });
  await assert.rejects(service.restart(actor, ID), { status: 409, code: 'CHALLENGE_IN_PROGRESS' });
});

test('repetir la escena puede subir el mejor puntaje, pero el primero se conserva', async () => {
  const { db, service } = build();
  await play(service, ['c', 'b', 'a']); // pasivo en los tres pasos
  const restarted = await service.restart(actor, ID);
  assert.equal(restarted.challenge.view.transcript.length, 0);
  assert.equal(restarted.challenge.progress.runs, 1);
  const second = await play(service, ['b', 'a', 'c']);
  assert.equal(second.challenge.progress.first_score, 0);
  assert.equal(second.challenge.progress.best_score, 100);
  assert.equal(second.challenge.progress.runs, 2);
  assert.deepEqual(db.state.events.filter(event => event.kind !== 'answer').map(event => event.kind), ['complete', 'restart', 'complete']);
});

test('respuestas fuera de turno, opciones que no existen o escenas terminadas se rechazan sin guardar', async () => {
  const { db, service } = build();
  await assert.rejects(service.answer(actor, ID, { step: 1, option: 'a' }), { status: 409, code: 'SCENE_STEP_MISMATCH' });
  await assert.rejects(service.answer(actor, ID, { step: 0, option: 'z' }), { status: 400, code: 'SCENE_OPTION_INVALID' });
  assert.equal(db.state.rpc.length, 0);
  await play(service, ['b', 'a', 'c']);
  await assert.rejects(service.answer(actor, ID, { step: 3, option: 'a' }), { status: 400, code: 'SCENE_FINISHED' });
});

test('si otra pestaña avanzó entretanto, no se pisa el avance', async () => {
  const { db, service } = build();
  await service.answer(actor, ID, { step: 0, option: 'b' });
  const originalRpc = db.rpc.bind(db);
  db.rpc = async (name, args) => {
    db.state.progress[0].revision += 1; // otra petición guardó justo antes
    return originalRpc(name, args);
  };
  await assert.rejects(service.answer(actor, ID, { step: 1, option: 'a' }), { status: 409, code: 'CHALLENGE_CONFLICT' });
});

test('si el contenido cambia de versión, el intento a medias empieza de nuevo y los puntajes se conservan', async () => {
  const { db, service } = build();
  await play(service, ['b', 'a', 'c']);
  await service.restart(actor, ID);
  await service.answer(actor, ID, { step: 0, option: 'a' });
  const v2 = { ...CHALLENGES.get(ID), version: 2 };
  db.state.publications[0].version = 2;
  const next = createChallengeService(db, { catalog: new Map([[ID, v2]]), now: () => T0, diagnosticResults: async () => [] });
  const read = await next.read(actor, ID);
  assert.equal(read.challenge.view.transcript.length, 0);
  assert.equal(read.challenge.progress.best_score, 100);
  const saved = await next.answer(actor, ID, { step: 0, option: 'b' });
  assert.equal(saved.challenge.view.transcript.length, 1);
  assert.equal(db.state.progress[0].version, 2);
});

test('Developer publica y retira con historial, y la vista previa corrige sin guardar nada', async () => {
  const { db, service } = build({ published: false });
  let listed = await service.manageList();
  assert.equal(listed.challenges[0].visible, false);
  assert.equal(listed.challenges[0].publication, null);

  listed = await service.setPublication(developer, ID, 'published');
  assert.equal(listed.challenges[0].visible, true);
  await service.setPublication(developer, ID, 'retired');
  assert.deepEqual(db.state.publicationLog.map(row => [row.status, row.changed_by]), [['published', 'dev1'], ['retired', 'dev1']]);

  const preview = service.preview(ID, [{ step: 0, option: 'b' }, { step: 1, option: 'a' }, { step: 2, option: 'c' }]);
  assert.equal(preview.challenge.view.result.score, 100);
  assert.equal(db.state.progress.length, 0);
  assert.throws(() => service.preview(ID, [{ step: 1, option: 'a' }]), { status: 400 });
});

test('el conteo de Developer separa quién empezó y quién completó', async () => {
  const { service } = build();
  await play(service, ['b', 'a', 'c']);
  const other = { id: 'u2', company_id: 'c1' };
  await service.answer(other, ID, { step: 0, option: 'a' });
  assert.deepEqual((await service.manageList()).challenges[0].stats, { started: 2, completed: 1 });
});

test('no se puede abrir ni responder un desafío que no se asignó a la persona', async () => {
  const { db, service } = build({ assigned: false });
  await assert.rejects(service.read(actor, ID), { status: 403, code: 'CHALLENGE_NOT_ASSIGNED' });
  await assert.rejects(service.answer(actor, ID, { step: 0, option: 'b' }), { status: 403, code: 'CHALLENGE_NOT_ASSIGNED' });
  assert.equal(db.state.rpc.length, 0);
  await service.list(actor); // al entrar a Desafíos se le asigna el del día
  assert.equal((await service.read(actor, ID)).challenge.id, ID);
});

test('la cobertura cuenta a quienes hoy recibieron menos desafíos de los que les tocan', async () => {
  const { db, service } = build({ assigned: false });
  // u1 en intensivo con un solo desafío publicado (le tocan 3); u2 en rutina con el suyo; u3 tiene uno ya retirado.
  db.state.assignments.push(
    { user_id: 'u1', company_id: 'c1', day: DAY, slot: 0, challenge_id: ID, mode: 'intensive', reason: {} },
    { user_id: 'u2', company_id: 'c1', day: DAY, slot: 0, challenge_id: ID, mode: 'routine', reason: {} },
    { user_id: 'u3', company_id: 'c1', day: DAY, slot: 0, challenge_id: 'otro-retirado', mode: 'routine', reason: {} },
    { user_id: 'u4', company_id: 'c1', day: '2026-11-29', slot: 0, challenge_id: ID, mode: 'intensive', reason: {} },
  );
  const coverage = await service.coverage();
  assert.equal(coverage.day, DAY);
  assert.equal(coverage.published, 1);
  assert.equal(coverage.unpublished, CHALLENGES.size - 1);
  assert.deepEqual(coverage.per_day, { routine: 1, intensive: 3 });
  assert.deepEqual(coverage.today, { people: 3, intensive: 1, short: 2 });
  assert.deepEqual((await service.manageList()).coverage, coverage);
});

test('Developer ve qué competencias piden desafíos y cuáles sin publicar se necesitan', async () => {
  const skill = (skill_name, correct, total = 4) => ({ skill_name, correct, total });
  const COMUNICACION = CHALLENGES.get(ID).competency;
  const { db, service } = build({
    published: false,
    latestDiagnostics: async () => [
      // u1 y u2 están por debajo de la meta en comunicación (con otra escritura del nombre); u2 también en Jira.
      { user_id: 'u1', percentage: 40, bySkill: [skill(COMUNICACION, 1), skill('Excel Básico', 4)] },
      { user_id: 'u2', percentage: 30, bySkill: [skill(COMUNICACION.toUpperCase(), 2), skill('Jira', 0), skill('Competencia sin desafíos', 1)] },
      { user_id: 'u3', percentage: 90, bySkill: [skill(COMUNICACION, 4)] },
    ],
  });
  let listed = await service.manageList();
  assert.equal(listed.demand.target, 3);
  assert.equal(listed.demand.threshold, 70);
  const byName = new Map(listed.demand.competencies.map(item => [item.competency, item]));
  assert.deepEqual(byName.get(COMUNICACION), { competency: COMUNICACION, people: 2, published: 0, ready: 1 });
  assert.deepEqual(byName.get('Competencia sin desafíos'), { competency: 'Competencia sin desafíos', people: 1, published: 0, ready: 0 });
  assert.equal(byName.has('Excel Básico'), false); // u1 lo tiene en la meta
  assert.equal(listed.demand.competencies[0].competency, COMUNICACION); // la que más gente necesita, primero
  assert.equal(listed.demand.uncovered, listed.demand.competencies.length);
  assert.equal(listed.challenges.find(item => item.id === ID).needed, 2);
  assert.equal(listed.challenges.find(item => item.competency === 'Excel Básico').needed, 0);

  // Publicado ya no se marca; retirado tampoco (se retiró a propósito).
  listed = await service.setPublication(developer, ID, 'published');
  assert.equal(listed.challenges.find(item => item.id === ID).needed, 0);
  assert.deepEqual(listed.demand.competencies.find(item => item.competency === COMUNICACION), { competency: COMUNICACION, people: 2, published: 1, ready: 0 });
  listed = await service.setPublication(developer, ID, 'retired');
  assert.equal(listed.challenges.find(item => item.id === ID).needed, 0);
  assert.equal(listed.demand.competencies.find(item => item.competency === COMUNICACION).ready, 0);
  assert.equal(db.state.publicationLog.length, 2);
});

test('si el diagnóstico no responde, la lista de Developer sale igual sin la demanda', async () => {
  const log = console.error;
  console.error = () => {};
  try {
    const { service } = build({ latestDiagnostics: async () => { throw new Error('caído'); } });
    const listed = await service.manageList();
    assert.equal(listed.demand, null);
    assert.equal(listed.challenges.length, CHALLENGES.size);
    assert.ok(listed.challenges.every(item => item.needed === 0));
  } finally {
    console.error = log;
  }
});
