import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStreak, createStreakService, goldDaysOf, shiftDay } from '../services/streakService.js';

test('shiftDay cruza meses y años', () => {
  assert.equal(shiftDay('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
});

test('la racha cuenta días seguidos hasta hoy', () => {
  const streak = computeStreak(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-01'], '2026-12-01');
  assert.equal(streak.current, 3);
  assert.equal(streak.practiced_today, true);
  assert.equal(streak.at_risk, false);
});

test('si practicó ayer y hoy no, la racha sigue viva pero en riesgo', () => {
  const streak = computeStreak(['2026-11-29', '2026-11-30'], '2026-12-01');
  assert.equal(streak.current, 2);
  assert.equal(streak.practiced_today, false);
  assert.equal(streak.at_risk, true);
});

test('un día sin practicar corta la racha; la mejor racha se conserva', () => {
  const streak = computeStreak(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-29'], '2026-12-01');
  assert.equal(streak.current, 0);
  assert.equal(streak.longest, 4);
  assert.equal(streak.at_risk, false);
  assert.equal(streak.last_day, '2026-11-29');
});

test('la semana va de lunes a domingo y marca hoy y los días futuros', () => {
  // 2026-12-01 es martes.
  const { week } = computeStreak(['2026-11-30'], '2026-12-01');
  assert.deepEqual(week.map(day => day.label), ['L', 'M', 'X', 'J', 'V', 'S', 'D']);
  assert.equal(week[0].day, '2026-11-30');
  assert.equal(week[0].done, true);
  assert.equal(week[1].today, true);
  assert.equal(week[2].future, true);
});

/** Base mínima: cada tabla devuelve sus filas filtradas por eq/in/gte, con paginación por range. */
const fakeDb = (tables) => ({
  from(table) {
    let rows = [...(tables[table] || [])];
    const builder = {
      select: () => builder,
      eq: (column, value) => { rows = rows.filter(row => row[column] === value); return builder; },
      in: (column, values) => { rows = rows.filter(row => values.includes(row[column])); return builder; },
      gte: (column, value) => { rows = rows.filter(row => row[column] >= value); return builder; },
      order: () => builder,
      range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
      maybeSingle: async () => ({ data: rows[0] || null, error: null }),
    };
    return builder;
  },
});

test('la racha junta cursos y desafíos, solo de la persona y su empresa, en hora de Colombia', async () => {
  const now = () => Date.parse('2026-12-01T20:00:00Z'); // 3:00 p. m. en Bogotá
  const db = fakeDb({
    challenge_events: [
      { id: 'e1', user_id: 'u1', company_id: 'c1', kind: 'complete', created_at: '2026-12-01T15:00:00Z' },
      { id: 'e2', user_id: 'u1', company_id: 'c1', kind: 'answer', created_at: '2026-11-28T15:00:00Z' }, // responder no cuenta
      { id: 'e3', user_id: 'u2', company_id: 'c1', kind: 'complete', created_at: '2026-11-29T15:00:00Z' }, // otra persona
    ],
    learning_enrollments: [{ id: 10, user_id: 'u1', company_id: 'c1' }, { id: 11, user_id: 'u1', company_id: 'c2' }],
    // 2026-12-01T02:00Z todavía es 30 de noviembre en Bogotá.
    learning_block_completions: [{ enrollment_id: 10, block_id: 'b1', completed_at: '2026-12-01T02:00:00Z' }, { enrollment_id: 11, block_id: 'b2', completed_at: '2026-11-28T15:00:00Z' }],
    learning_quiz_attempts: [
      { id: 'q1', enrollment_id: 10, passed: true, created_at: '2026-11-29T16:00:00Z' },
      { id: 'q2', enrollment_id: 10, passed: false, created_at: '2026-11-28T16:00:00Z' }, // quiz no aprobado no cuenta
    ],
  });
  const streak = await createStreakService(db, { now }).read({ id: 'u1', company_id: 'c1' });
  assert.equal(streak.today, '2026-12-01');
  assert.equal(streak.current, 3);
  assert.equal(streak.practiced_today, true);
  // Lo del 28 (una respuesta suelta, un quiz no aprobado y un curso de otra empresa) no cuenta: la racha empieza el 29.
  assert.equal(streak.longest, 3);
  assert.equal(streak.week[0].done, true);
});

test('día dorado: terminó todos los desafíos que le tocaban ese día', () => {
  const assignments = [
    { day: '2026-11-29', challenge_id: 'a' }, { day: '2026-11-29', challenge_id: 'b' }, { day: '2026-11-29', challenge_id: 'c' },
    { day: '2026-11-30', challenge_id: 'd' }, { day: '2026-11-30', challenge_id: 'e' },
    { day: '2026-12-01', challenge_id: 'f' },
  ];
  const completions = [
    { day: '2026-11-29', challenge_id: 'a' }, { day: '2026-11-29', challenge_id: 'b' }, { day: '2026-11-29', challenge_id: 'c' },
    { day: '2026-11-30', challenge_id: 'd' }, // le faltó la "e"
    { day: '2026-12-01', challenge_id: 'f' },
  ];
  assert.deepEqual(goldDaysOf(assignments, completions), ['2026-11-29', '2026-12-01']);
  // Uno que ya había completado antes no se le exige ese día.
  const withRepeat = [...assignments, { day: '2026-12-01', challenge_id: 'a' }];
  assert.deepEqual(goldDaysOf(withRepeat, completions, new Map([['a', '2026-11-29']])), ['2026-11-29', '2026-12-01']);
  assert.deepEqual(goldDaysOf([], completions), []);
});

test('la racha marca los días dorados en la semana y los entrega para el calendario', () => {
  const streak = computeStreak(['2026-11-30', '2026-12-01'], '2026-12-01', ['2026-12-01', '2026-11-15']);
  assert.equal(streak.gold_today, true);
  assert.deepEqual(streak.days, ['2026-11-30', '2026-12-01']);
  assert.deepEqual(streak.gold_days, ['2026-12-01'], 'un día dorado sin práctica registrada no cuenta');
  assert.equal(streak.week[0].gold, false);
  assert.equal(streak.week[1].gold, true);
});

const companyDb = () => fakeDb({
  users: [{ id: 'u1', company_id: 'c1' }, { id: 'u2', company_id: 'c1' }, { id: 'u9', company_id: 'c2' }],
  challenge_events: [
    { id: 'e1', user_id: 'u1', company_id: 'c1', challenge_id: 'x', kind: 'complete', created_at: '2026-12-01T15:00:00Z' },
    { id: 'e2', user_id: 'u2', company_id: 'c1', challenge_id: 'y', kind: 'complete', created_at: '2026-11-30T15:00:00Z' },
    { id: 'e3', user_id: 'u9', company_id: 'c2', challenge_id: 'z', kind: 'complete', created_at: '2026-12-01T15:00:00Z' },
  ],
  challenge_assignments: [
    { user_id: 'u1', company_id: 'c1', day: '2026-12-01', slot: 0, challenge_id: 'x' },
    { user_id: 'u2', company_id: 'c1', day: '2026-11-30', slot: 0, challenge_id: 'y' },
    { user_id: 'u2', company_id: 'c1', day: '2026-11-30', slot: 1, challenge_id: 'w' },
  ],
  challenge_progress: [],
  learning_enrollments: [{ id: 20, user_id: 'u2', company_id: 'c1' }],
  learning_block_completions: [{ enrollment_id: 20, block_id: 'b', completed_at: '2026-11-29T15:00:00Z' }],
  learning_quiz_attempts: [],
});
const NOW = () => Date.parse('2026-12-01T20:00:00Z');
const admin = { id: 'u1', company_id: 'c1', role: 'Admin' };

test('la administración ve la racha de cada persona de su empresa, y solo de su empresa', async () => {
  const { members } = await createStreakService(companyDb(), { now: NOW }).team(admin);
  assert.deepEqual(members.map(item => item.user_id), ['u1', 'u2']);
  const [first, second] = members;
  assert.equal(first.current, 1);
  assert.equal(first.gold_today, true, 'terminó el único desafío que le tocaba');
  assert.equal(second.current, 2, 'curso el 29 y desafío el 30');
  assert.equal(second.at_risk, true);
  assert.equal(second.practiced_today, false);
  assert.equal('days' in second, false, 'el calendario se pide por persona');
});

test('la administración abre el calendario de una persona de su empresa', async () => {
  const service = createStreakService(companyDb(), { now: NOW });
  const streak = await service.member(admin, 'u2');
  assert.deepEqual(streak.days, ['2026-11-29', '2026-11-30']);
  assert.deepEqual(streak.gold_days, [], 'el 30 le faltó un desafío');
  await assert.rejects(service.member(admin, 'u9'), { status: 404 });
});

test('quien no administra no ve las rachas del equipo', async () => {
  const service = createStreakService(companyDb(), { now: NOW });
  const worker = { id: 'u2', company_id: 'c1', role: 'Trabajador' };
  await assert.rejects(service.team(worker), { status: 403 });
  await assert.rejects(service.member(worker, 'u1'), { status: 403 });
});
