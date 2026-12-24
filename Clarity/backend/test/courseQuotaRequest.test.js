import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createCourseManagementService } from '../services/courseManagementService.js';

const admin = { id: randomUUID(), role: 'Admin', company_id: randomUUID() };
const message = 'Necesitamos ampliar el cupo de cursos propios.';

function fakeDb({ rpcError = null, ticket = { id: 't1', title: 'Cupo' }, provider = null } = {}) {
  const calls = { rpc: [] };
  return {
    calls,
    rpc: async (name, args) => { calls.rpc.push([name, args]); return rpcError ? { data: null, error: rpcError } : { data: 't1', error: null }; },
    from(table) {
      const query = {
        select: () => query, eq: () => query, order: () => query,
        maybeSingle: async () => ({ data: table === 'support_tickets' ? ticket : provider, error: null }),
        then: resolve => resolve({ data: [{ id: 's1', skill: 'Excel' }], error: null }),
      };
      return query;
    },
  };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('el administrador pide ampliar el cupo: queda como ticket con su clave y avisa al equipo', async () => {
  const db = fakeDb();
  const notified = [];
  const key = randomUUID();
  const result = await createCourseManagementService(db, { notify: async event => { notified.push(event); } }).requestQuota(admin, { message, request_key: key });
  await flush();
  assert.deepEqual(result, { id: 't1' });
  assert.deepEqual(db.calls.rpc[0], ['request_course_quota', { p_request_key: key, p_actor_id: admin.id, p_company_id: admin.company_id, p_message: message }]);
  assert.equal(notified.length, 1);
  assert.equal(notified[0].kind, 'created');
});

test('quien no es administrador de empresa no puede pedirlo, y el texto se valida', async () => {
  const service = createCourseManagementService(fakeDb(), { notify: async () => {} });
  await assert.rejects(service.requestQuota({ ...admin, role: 'Usuario' }, { message, request_key: randomUUID() }), { code: 'REQUEST_FORBIDDEN' });
  await assert.rejects(service.requestQuota(admin, { message: 'corto', request_key: randomUUID() }), { code: 'INVALID_REQUEST' });
  await assert.rejects(service.requestQuota(admin, { message, request_key: 'no-es-uuid' }), { code: 'INVALID_REQUEST' });
});

test('si el aviso por correo falla, la solicitud igual se guarda y no se espera al correo', async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args);
  try {
    let release;
    const notify = () => new Promise((_resolve, reject) => { release = () => reject(new Error('Resend caído')); });
    const result = await createCourseManagementService(fakeDb(), { notify }).requestQuota(admin, { message, request_key: randomUUID() });
    assert.deepEqual(result, { id: 't1' });
    await flush();
    release();
    await flush();
    assert.ok(errors.some(args => String(args[0]).includes('ticket de cupo')));
  } finally { console.error = original; }
});

test('si la base rechaza la solicitud el error sube y no se manda ningún correo', async () => {
  let notified = false;
  const service = createCourseManagementService(fakeDb({ rpcError: new Error('COURSE_FORBIDDEN') }), { notify: async () => { notified = true; } });
  await assert.rejects(service.requestQuota(admin, { message, request_key: randomUUID() }), /COURSE_FORBIDDEN/);
  await flush();
  assert.equal(notified, false);
});

test('taxonomy lista las competencias y isProviderCourse distingue los cursos de proveedor', async () => {
  const service = createCourseManagementService(fakeDb({ provider: { provider_id: 'p1' } }));
  assert.deepEqual(await service.taxonomy(), [{ id: 's1', skill: 'Excel', category: null }]);
  assert.equal(await service.isProviderCourse(randomUUID()), true);
  assert.equal(await createCourseManagementService(fakeDb({ provider: { provider_id: null } })).isProviderCourse(randomUUID()), false);
  assert.equal(await createCourseManagementService(fakeDb({ provider: null })).isProviderCourse(randomUUID()), false);
});
