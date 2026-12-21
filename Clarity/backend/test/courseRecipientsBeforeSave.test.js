import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourseManagementService } from '../services/courseManagementService.js';

const SKILL = '00000000-0000-4000-8000-0000000000a1';
const OTHER_COMPANY_USER = '00000000-0000-4000-8000-0000000000b2';

// Base mínima: cada tabla responde lo que se le indique; los rpc quedan anotados.
function fakeDb({ users = [], groups = [] } = {}) {
  const calls = { rpc: [], queries: [] };
  const rows = { skills: [{ id: SKILL, name: 'Liderazgo' }], users, company_groups: groups, companies: [{ id: 'c1' }] };
  return {
    calls,
    from(table) {
      const query = { table, filters: [] };
      calls.queries.push(query);
      const builder = new Proxy({}, {
        get(_t, prop) {
          if (prop === 'then') return (resolve, reject) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve, reject);
          return (...args) => { query.filters.push([prop, ...args]); return builder; };
        },
      });
      return builder;
    },
    async rpc(name) {
      calls.rpc.push(name);
      if (name === 'save_managed_course') return { data: { id: 'c-new', owner_company_id: 'c1', status: 'draft', title: 'Curso' }, error: null };
      return { data: null, error: null };
    },
  };
}

const admin = { role: 'Admin', id: 'u-admin', company_id: 'c1' };
const input = {
  creation_key: '00000000-0000-4000-8000-0000000000c1',
  title: 'Curso', description: 'Descripción', competencies: ['Liderazgo'], skill_ids: [SKILL],
  unlisted: true, recipient_user_ids: [OTHER_COMPANY_USER],
};

test('un destinatario que no es de la empresa rechaza el curso ANTES de guardarlo', async () => {
  const db = fakeDb({ users: [] }); // la persona no es una persona activa de esa empresa
  await assert.rejects(createCourseManagementService(db).save(admin, input), { code: 'RECIPIENTS_INVALID', status: 400 });
  assert.equal(db.calls.rpc.includes('save_managed_course'), false, 'el curso no debe haberse creado');
  const usersQuery = db.calls.queries.find(q => q.table === 'users');
  assert.ok(usersQuery.filters.some(([op, col, val]) => op === 'eq' && col === 'company_id' && val === 'c1'), 'se filtra por la empresa del admin');
});

test('con destinatarios válidos el curso se guarda y luego se asignan', async () => {
  const db = fakeDb({ users: [{ id: OTHER_COMPANY_USER }] });
  await createCourseManagementService(db).save(admin, input);
  assert.deepEqual(db.calls.rpc.slice(0, 2), ['save_managed_course', 'set_course_recipients']);
});
