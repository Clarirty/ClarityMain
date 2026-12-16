import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createCourseManagementService } from '../services/courseManagementService.js';

const company = randomUUID(), otherCompany = randomUUID();
const admin = { id: randomUUID(), role: 'Admin', company_id: company };
const person = randomUUID(), group = randomUUID();

const clarityCourse = { id: randomUUID(), title: 'Ciberseguridad', status: 'published', visibility: 'global', audience_company_ids: [], owner_company_id: null, due_days: 14, mandatory: false, unlisted: false };
const ownCourse = { ...clarityCourse, id: randomUUID(), visibility: 'public', audience_company_ids: [company], owner_company_id: company, created_by: admin.id };
const otherCourse = { ...clarityCourse, id: randomUUID(), visibility: 'public', audience_company_ids: [otherCompany], owner_company_id: otherCompany };
const draftCourse = { ...clarityCourse, id: randomUUID(), status: 'draft', created_by: randomUUID() };

/** Base falsa: cursos, modos de acceso y destinatarios por empresa; registra las llamadas al RPC de acceso. */
function fakeDb({ access = [], recipients = [], rpcError = null, assigned = 3 } = {}) {
  const courses = [clarityCourse, ownCourse, otherCourse, draftCourse];
  const rpcCalls = [];
  return {
    rpcCalls,
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (rpcError) return { data: null, error: rpcError };
      if (name === 'set_company_course_access') {
        const row = access.find(item => item.course_id === args.p_course_id);
        if (row) row.mode = args.p_mode; else access.push({ course_id: args.p_course_id, mode: args.p_mode });
        recipients.splice(0, recipients.length,
          ...args.p_user_ids.map(user_id => ({ course_id: args.p_course_id, user_id, group_id: null, company_id: args.p_company_id })),
          ...args.p_group_ids.map(group_id => ({ course_id: args.p_course_id, user_id: null, group_id, company_id: args.p_company_id })));
        return { data: assigned, error: null };
      }
      throw new Error(`rpc inesperado: ${name}`);
    },
    from(table) {
      const filters = [];
      const matches = row => filters.every(([column, value]) => row[column] === value);
      const query = {
        select: () => query,
        eq: (column, value) => { filters.push([column, value]); return query; },
        maybeSingle: async () => ({ data: courses.find(matches) || null, error: null }),
        then: resolve => {
          if (table === 'course_company_access') return resolve({ data: filters.some(([column, value]) => column === 'company_id' && value === company) ? access : [], error: null });
          if (table === 'course_recipients') return resolve({ data: recipients.filter(matches), error: null });
          throw new Error(`tabla inesperada: ${table}`);
        },
      };
      return query;
    },
  };
}

test('el admin ve el acceso de su empresa a un curso de Clarity: sugerencia por defecto y el plazo que fijó su dueño', async () => {
  const access = await createCourseManagementService(fakeDb()).getAccess(admin, clarityCourse.id);
  assert.deepEqual(access, { course_id: clarityCourse.id, mode: 'suggested', due_days: 14, recipient_user_ids: [], recipient_group_ids: [] });
});

test('el admin deja un curso de Clarity como no listado para personas y grupos de su empresa, todo en una sola operación', async () => {
  const db = fakeDb();
  const result = await createCourseManagementService(db).setAccess(admin, clarityCourse.id, { mode: 'unlisted', recipient_user_ids: [person, person], recipient_group_ids: [group] });
  assert.deepEqual(db.rpcCalls, [{ name: 'set_company_course_access', args: {
    p_course_id: clarityCourse.id, p_company_id: company, p_actor_id: admin.id, p_mode: 'unlisted', p_user_ids: [person], p_group_ids: [group],
  } }]);
  assert.equal(result.mode, 'unlisted');
  assert.deepEqual(result.recipient_user_ids, [person]);
  assert.deepEqual(result.recipient_group_ids, [group]);
  assert.equal(result.assigned_now, 3);
});

test('obligatorio para todos o sugerencia no llevan personas elegidas', async () => {
  const db = fakeDb();
  await createCourseManagementService(db).setAccess(admin, clarityCourse.id, { mode: 'mandatory', recipient_user_ids: [person] });
  assert.deepEqual(db.rpcCalls[0].args.p_user_ids, []);
  assert.equal(db.rpcCalls[0].args.p_mode, 'mandatory');
});

test('no listado sin personas ni grupos no se guarda', async () => {
  const db = fakeDb();
  await assert.rejects(createCourseManagementService(db).setAccess(admin, clarityCourse.id, { mode: 'unlisted' }), { code: 'RECIPIENTS_REQUIRED' });
  assert.equal(db.rpcCalls.length, 0);
});

test('un modo desconocido o datos inválidos se rechazan', async () => {
  const service = createCourseManagementService(fakeDb());
  await assert.rejects(service.setAccess(admin, clarityCourse.id, { mode: 'private' }), { code: 'INVALID_ACCESS' });
  await assert.rejects(service.setAccess(admin, clarityCourse.id, { mode: 'unlisted', recipient_user_ids: ['no-es-uuid'] }), { code: 'INVALID_ACCESS' });
});

test('sus propios cursos se comparten desde el curso, no desde el acceso', async () => {
  await assert.rejects(createCourseManagementService(fakeDb()).getAccess(admin, ownCourse.id), { code: 'ACCESS_OWN_COURSE' });
});

test('un curso que la empresa no puede ver, un borrador ajeno o un Developer no tienen acceso que decidir', async () => {
  const service = createCourseManagementService(fakeDb());
  await assert.rejects(service.getAccess(admin, otherCourse.id), { code: 'COURSE_NOT_FOUND' });
  await assert.rejects(service.getAccess(admin, draftCourse.id), { code: 'COURSE_NOT_FOUND' });
  await assert.rejects(service.setAccess({ id: randomUUID(), role: 'Developer', company_id: null }, clarityCourse.id, { mode: 'mandatory' }), { code: 'ACCESS_FORBIDDEN' });
});

test('si la base rechaza a una persona o grupo, se explica', async () => {
  const service = createCourseManagementService(fakeDb({ rpcError: { message: 'RECIPIENTS_INVALID' } }));
  await assert.rejects(service.setAccess(admin, clarityCourse.id, { mode: 'unlisted', recipient_user_ids: [person] }), { code: 'RECIPIENTS_INVALID' });
});
