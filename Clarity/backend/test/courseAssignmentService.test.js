import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createCourseAssignmentService } from '../services/courseAssignmentService.js';

const NOW = Date.parse('2030-01-10T12:00:00Z');
const actor = { id: randomUUID(), role: 'Admin', company_id: randomUUID() };
const course = randomUUID(), ana = randomUUID(), luis = randomUUID();

let calls, rpcResult, courseRow, coursesRows, service;

const fakeDb = () => ({
  from(table) {
    const query = { table, ops: [] };
    const builder = new Proxy({}, { get: (_t, prop) => {
      if (prop === 'then') return (resolve) => resolve(table === 'course_catalog' ? { data: coursesRows, error: null } : { data: courseRow, error: null });
      if (prop === 'maybeSingle') return async () => ({ data: courseRow, error: null });
      return (...args) => { query.ops.push([prop, args]); calls.queries.push(query); return builder; };
    } });
    return builder;
  },
  rpc: async (name, args) => { calls.rpc.push({ name, args }); return typeof rpcResult === 'function' ? rpcResult(args) : rpcResult; },
});

beforeEach(() => {
  mock.restoreAll();
  calls = { rpc: [], queries: [] };
  courseRow = { due_days: 30 };
  coursesRows = [{ id: course, title: 'Excel', description: null, duration_hours: 4, competencies: ['Excel'], due_days: 30 }];
  rpcResult = (args) => ({ data: args.p_user_ids.map((id) => ({ user_id: id, outcome: 'assigned' })), error: null });
  service = createCourseAssignmentService(fakeDb(), { now: () => NOW });
});

test('asigna con la empresa y quien asigna tomados de la sesión, y resume por resultado', async () => {
  rpcResult = (args) => ({ data: [{ user_id: ana, outcome: 'assigned' }, { user_id: luis, outcome: 'not_eligible' }], error: null, args });
  const result = await service.assign(actor, { courseId: course, userIds: [ana, luis, ana], dueAt: '2030-02-01T00:00:00Z' });
  assert.deepEqual(calls.rpc[0].args, { p_company_id: actor.company_id, p_course_id: course, p_user_ids: [ana, luis], p_due_at: '2030-02-01T00:00:00.000Z', p_assigned_by: actor.id });
  assert.equal(result.summary.assigned, 1);
  assert.equal(result.summary.not_eligible, 1);
  assert.equal(result.summary.upgraded, 0);
  assert.deepEqual(result.results, [{ userId: ana, outcome: 'assigned' }, { userId: luis, outcome: 'not_eligible' }]);
});

test('sin fecha elegida usa el plazo del curso; si el curso no tiene plazo no asigna', async () => {
  const result = await service.assign(actor, { courseId: course, userIds: [ana] });
  assert.equal(result.dueAt, new Date(NOW + 30 * 86_400_000).toISOString());

  courseRow = { due_days: null };
  calls.rpc.length = 0;
  await assert.rejects(service.assign(actor, { courseId: course, userIds: [ana] }), { status: 400, code: 'DUE_DATE_REQUIRED' });
  assert.equal(calls.rpc.length, 0, 'sin fecha no se llega a asignar');
});

test('valida la fecha elegida: debe existir, ser futura y no pasar de 2 años', async () => {
  const ask = (dueAt) => service.assign(actor, { courseId: course, userIds: [ana], dueAt });
  await assert.rejects(ask('mañana'), { code: 'INVALID_DUE_DATE' });
  await assert.rejects(ask('2030-01-01T00:00:00Z'), { code: 'DUE_DATE_IN_PAST' });
  await assert.rejects(ask('2033-01-01T00:00:00Z'), { code: 'DUE_DATE_TOO_FAR' });
  assert.equal(calls.rpc.length, 0);
});

test('rechaza peticiones mal formadas: sin curso, sin personas, demasiadas personas o ids inválidos', async () => {
  const bad = (input) => assert.rejects(service.assign(actor, input), { status: 400, code: 'INVALID_ASSIGNMENT' });
  await bad({});
  await bad(undefined);
  await bad({ courseId: course, userIds: [] });
  await bad({ courseId: 'x', userIds: [ana] });
  await bad({ courseId: course, userIds: ['no-es-uuid'] });
  await bad({ courseId: course, userIds: Array.from({ length: 201 }, () => randomUUID()) });
  assert.equal(calls.rpc.length, 0);
});

test('traduce los errores de la base: curso no disponible → 404; otros → 500 sin filtrar detalles', async () => {
  mock.method(console, 'error', () => {});
  rpcResult = { data: null, error: { message: 'COURSE_NOT_FOUND' } };
  await assert.rejects(service.assign(actor, { courseId: course, userIds: [ana] }), { status: 404, code: 'COURSE_NOT_FOUND' });
  rpcResult = { data: null, error: { message: 'connection refused 10.0.0.5' } };
  await assert.rejects(service.assign(actor, { courseId: course, userIds: [ana] }), (error) => error.status === 500 && !/10\.0\.0\.5/.test(error.message));
});

test('lista los cursos asignables, cada uno con su plazo', async () => {
  const result = await service.listAssignable(actor);
  assert.deepEqual(result, { courses: [{ id: course, title: 'Excel', description: '', durationHours: 4, competencies: ['Excel'], dueDays: 30 }] });
  const filter = calls.queries.flatMap((query) => query.ops).find(([name]) => name === 'or')[1][0];
  assert.ok(filter.includes(`audience_company_ids.cs.{${actor.company_id}}`));
  coursesRows = [{ ...coursesRows[0], due_days: null }];
  assert.equal((await service.listAssignable(actor)).courses[0].dueDays, null);
});
