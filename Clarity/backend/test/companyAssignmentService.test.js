import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompanyAssignmentService } from '../services/companyAssignmentService.js';

const actor = { id: 'admin', company_id: 'company' };
const rowsWith = adminsTrain => ({
  companies: [{ id: 'company', admins_train: adminsTrain }],
  users: [
    { id: 'worker', company_id: 'company', role: 'Usuario', status: 'active', full_name: 'Trabajadora' },
    { id: 'admin', company_id: 'company', role: 'Admin', status: 'active', full_name: 'Administradora' },
    { id: 'other', company_id: 'other', role: 'Usuario', status: 'active', full_name: 'Otra' },
  ],
  company_groups: [{ id: 'g1', company_id: 'company', name: 'Recursos Humanos', company_group_members: [{ user_id: 'worker' }] }],
});

function fakeDb(adminsTrain) {
  const table = data => ({
    from(name) {
      let items = [...data[name]];
      const query = {
        select: () => query,
        eq: (key, value) => { items = items.filter(item => item[key] === value); return query; },
        in: (key, values) => { items = items.filter(item => values.includes(item[key])); return query; },
        or: () => query,
        order: () => query,
        range: async (from, to) => ({ data: items.slice(from, to + 1), error: null }),
        maybeSingle: async () => ({ data: items[0] || null, error: null }),
        then: resolve => resolve({ data: items, error: null }),
      };
      return query;
    },
  });
  return table(rowsWith(adminsTrain));
}

test('las personas para compartir un curso excluyen Admin cuando la opción está apagada, e incluyen los grupos', async () => {
  const options = await createCompanyAssignmentService(fakeDb(false)).options(actor);
  assert.deepEqual(options.people.map(person => person.id), ['worker']);
  assert.equal(options.adminsTrain, false);
  assert.deepEqual(options.groups, [{ id: 'g1', name: 'Recursos Humanos', member_ids: ['worker'] }]);
  assert.equal('courses' in options, false);
});

test('las personas para compartir un curso incluyen Admin al habilitar su capacitación', async () => {
  const options = await createCompanyAssignmentService(fakeDb(true)).options(actor);
  assert.deepEqual(options.people.map(person => person.id), ['worker', 'admin']);
  assert.equal(options.adminsTrain, true);
});
