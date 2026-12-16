import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES } from '../services/challenges/challengeCatalog.js';
import { createChallengeService } from '../services/challenges/challengeService.js';
import { challengeDay, INTENSIVE_PER_DAY, pickChallenges, practiceNeeds } from '../services/challenges/dailyChallenges.js';
import { memoryChallengeDb } from './helpers/memoryChallengeDb.js';

const base = CHALLENGES.get('el-informe-que-nunca-llega');
const actor = { id: 'u1', company_id: 'c1' };
const T0 = Date.parse('2026-11-30T15:00:00Z'); // 10:00 en Bogotá
const first = () => 0; // "azar" fijo: siempre el primero del grupo

const exam = (percentage, skills) => ({ percentage, bySkill: skills.map(([skill_name, correct, total]) => ({ skill_name, correct, total })) });
const FAILED = exam(55, [['Comunicación asertiva y escucha activa', 1, 4], ['Excel Básico', 4, 4]]);
const PASSED = exam(85, [['Comunicación asertiva y escucha activa', 4, 4], ['Excel Básico', 3, 4]]);

// Catálogo de prueba: el mismo contenido con otros ids y competencias.
const variant = (id, competency) => ({ ...base, id, competency });
const CATALOG = new Map([
  variant('excel-uno', 'Excel Básico'),
  variant('asertiva-uno', 'Comunicación asertiva y escucha activa'),
  variant('asertiva-dos', 'Comunicacion Asertiva y Escucha Activa'),
  variant('presentar-uno', 'Presentaciones efectivas'),
  variant('presentar-dos', 'Presentaciones efectivas'),
].map(definition => [definition.id, definition]));

const build = ({ results = [], now = () => T0, random = first } = {}) => {
  const db = memoryChallengeDb({ now });
  for (const id of CATALOG.keys()) db.state.publications.push({ challenge_id: id, status: 'published', version: base.version });
  const service = createChallengeService(db, { catalog: CATALOG, now, random, diagnosticResults: async () => results });
  return { db, service };
};

test('el día se cuenta en hora de Colombia', () => {
  assert.equal(challengeDay(Date.parse('2026-12-01T04:59:00Z')), '2026-11-30');
  assert.equal(challengeDay(Date.parse('2026-12-01T05:00:00Z')), '2026-12-01');
});

test('intensivo solo cuando no alcanzó la meta por segunda vez y el último examen sigue por debajo', () => {
  assert.equal(practiceNeeds([], 70).intensive, false);
  assert.equal(practiceNeeds([FAILED], 70).intensive, false);
  assert.equal(practiceNeeds([FAILED, FAILED], 70).intensive, true);
  assert.equal(practiceNeeds([PASSED, FAILED, FAILED], 70).intensive, false, 'si el último alcanza la meta vuelve a rutina');
  assert.deepEqual(practiceNeeds([FAILED], 70).weakCompetencies, ['Comunicación asertiva y escucha activa']);
});

test('se elige primero lo que hay que reforzar y sin completar, sin repetir', () => {
  const candidates = [...CATALOG.values()];
  const weak = ['Comunicación asertiva y escucha activa'];
  assert.deepEqual(pickChallenges({ candidates, weakCompetencies: weak, completedIds: [], count: 1, random: first }).map(item => item.id), ['asertiva-uno']);
  assert.deepEqual(pickChallenges({ candidates, weakCompetencies: weak, completedIds: ['asertiva-uno'], count: 1, random: first }).map(item => item.id), ['asertiva-dos']);
  const three = pickChallenges({ candidates, weakCompetencies: weak, completedIds: [], count: 3, random: first }).map(item => item.id);
  assert.deepEqual(three, ['asertiva-uno', 'asertiva-dos', 'excel-uno']);
  assert.equal(new Set(three).size, 3);
});

test('rutina: un desafío al día, el mismo durante todo el día, y queda registrado con su motivo', async () => {
  const { db, service } = build({ results: [FAILED] });
  const morning = await service.list(actor);
  assert.equal(morning.today.mode, 'routine');
  assert.equal(morning.today.per_day, 1);
  assert.deepEqual(morning.today.challenges.map(item => item.id), ['asertiva-uno']);
  assert.deepEqual(morning.today.practice_competencies, ['Comunicación asertiva y escucha activa']);
  await service.list(actor);
  assert.equal(db.state.assignments.length, 1);
  assert.deepEqual(db.state.assignments[0].reason, { failed_exams: 1, latest_score: 55, practice_competency: true });
});

test('intensivo: varios desafíos al día de lo que hay que reforzar; si pasa a intensivo a mitad del día se completan', async () => {
  let results = [FAILED];
  const db = memoryChallengeDb({ now: () => T0 });
  for (const id of CATALOG.keys()) db.state.publications.push({ challenge_id: id, status: 'published', version: base.version });
  const service = createChallengeService(db, { catalog: CATALOG, now: () => T0, random: first, diagnosticResults: async () => results });

  assert.equal((await service.list(actor)).today.challenges.length, 1);
  results = [FAILED, FAILED]; // presentó el diagnóstico otra vez y no alcanzó la meta
  const intensive = await service.list(actor);
  assert.equal(intensive.today.mode, 'intensive');
  assert.equal(intensive.today.challenges.length, INTENSIVE_PER_DAY);
  assert.deepEqual(intensive.today.challenges.map(item => item.id), ['asertiva-uno', 'asertiva-dos', 'excel-uno']);
  assert.deepEqual(db.state.assignments.map(row => row.slot), [0, 1, 2]);
});

test('al día siguiente toca otro y el anterior pasa a la lista de la persona', async () => {
  let time = T0;
  const { service } = build({ now: () => time });
  const today = await service.list(actor);
  const firstId = today.today.challenges[0].id;
  await service.answer(actor, firstId, { step: 0, option: 'b' });
  time += 24 * 60 * 60 * 1000;
  const tomorrow = await service.list(actor);
  assert.notEqual(tomorrow.today.challenges[0].id, firstId);
  assert.deepEqual(tomorrow.history.map(item => item.id), [firstId]);
  assert.equal(tomorrow.history[0].progress.status, 'in_progress');
});

test('"hecho hoy" se marca al terminar un intento ese día', async () => {
  const { service } = build();
  const id = (await service.list(actor)).today.challenges[0].id;
  for (const [step, option] of ['b', 'a', 'c'].entries()) await service.answer(actor, id, { step, option });
  const after = await service.list(actor);
  assert.equal(after.today.challenges[0].done_today, true);
  assert.equal(after.today.challenges[0].progress.best_score, 100);
});

test('si el diagnóstico no responde, se asigna en rutina igual', async () => {
  const db = memoryChallengeDb({ now: () => T0 });
  for (const id of CATALOG.keys()) db.state.publications.push({ challenge_id: id, status: 'published', version: base.version });
  const original = console.error;
  console.error = () => {};
  try {
    const service = createChallengeService(db, { catalog: CATALOG, now: () => T0, random: first, diagnosticResults: async () => { throw new Error('caído'); } });
    const listed = await service.list(actor);
    assert.equal(listed.today.mode, 'routine');
    assert.equal(listed.today.challenges.length, 1);
  } finally {
    console.error = original;
  }
});

test('nunca se asigna un desafío ya completado: si no quedan nuevos, se asignan menos', () => {
  const candidates = [...CATALOG.values()];
  const weak = ['Comunicación asertiva y escucha activa'];
  const allWeakDone = pickChallenges({ candidates, weakCompetencies: weak, completedIds: ['asertiva-uno', 'asertiva-dos'], count: 1, random: first }).map(item => item.id);
  assert.deepEqual(allWeakDone, ['excel-uno'], 'pasa a otra competencia antes que repetir');
  const everything = [...CATALOG.keys()];
  assert.deepEqual(pickChallenges({ candidates, weakCompetencies: weak, completedIds: everything, count: 3, random: first }), []);
  assert.deepEqual(pickChallenges({ candidates, weakCompetencies: weak, completedIds: everything.slice(1), count: 3, random: first }).map(item => item.id), ['excel-uno']);
});

test('un puesto de hoy con un desafío completado antes de hoy no se muestra y se reemplaza por uno nuevo', async () => {
  const { db, service } = build({ results: [FAILED] });
  const yesterday = '2026-11-29T15:00:00.000Z';
  // Lo dejó el reparto anterior, que rellenaba con repasos.
  db.state.assignments.push({ user_id: 'u1', company_id: 'c1', day: '2026-11-30', slot: 0, challenge_id: 'asertiva-uno', mode: 'routine', reason: {} });
  db.state.progress.push({ user_id: 'u1', company_id: 'c1', challenge_id: 'asertiva-uno', version: base.version, state: {}, runs: 1, first_score: 100, best_score: 100, completed_at: yesterday, revision: 1, updated_at: yesterday });
  const listed = await service.list(actor);
  assert.deepEqual(listed.today.challenges.map(item => item.id), ['asertiva-dos']);
  assert.ok(listed.history.some(item => item.id === 'asertiva-uno'), 'sigue en anteriores para repasarlo');
  assert.equal(db.state.assignments.length, 2, 'la fila vieja queda como registro');
});

test('si hoy repitió un desafío que ya había completado, sigue en la lista de hoy', async () => {
  const { db, service } = build({ results: [FAILED] });
  db.state.assignments.push({ user_id: 'u1', company_id: 'c1', day: '2026-11-30', slot: 0, challenge_id: 'asertiva-uno', mode: 'routine', reason: {} });
  db.state.progress.push({ user_id: 'u1', company_id: 'c1', challenge_id: 'asertiva-uno', version: base.version, state: {}, runs: 2, first_score: 60, best_score: 100, completed_at: '2026-11-29T15:00:00.000Z', revision: 2, updated_at: '2026-11-30T14:00:00.000Z' });
  const listed = await service.list(actor);
  assert.deepEqual(listed.today.challenges.map(item => item.id), ['asertiva-uno']);
});
