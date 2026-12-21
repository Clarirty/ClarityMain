import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompanyGroupService } from '../services/companyGroupService.js';

const actor = { id: 'admin', company_id: 'company' };

// Base en memoria con lo justo para grupos: filtra por eq/in, inserta, actualiza y borra.
function memoryDb() {
  const tables = {
    users: [
      { id: 'ana', company_id: 'company', status: 'active', role: 'Usuario' },
      { id: 'luis', company_id: 'company', status: 'active', role: 'Usuario' },
      { id: 'otra', company_id: 'other', status: 'active', role: 'Usuario' },
    ],
    company_groups: [],
    company_group_members: [],
  };
  const rpcCalls = [];
  let nextId = 1;
  const db = {
    tables, rpcCalls,
    // Imita save_company_group (script 0001): valida, guarda el grupo y reemplaza los miembros en un solo paso.
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (name !== 'save_company_group') return { data: 0, error: null };
      const ids = args.p_user_ids;
      const valid = ids.every(id => tables.users.some(user => user.id === id && user.company_id === args.p_company_id && user.status === 'active'));
      if (!valid) return { data: null, error: { code: 'P0001', message: 'GROUP_INVALID_MEMBERS' } };
      let group = args.p_group_id && tables.company_groups.find(row => row.id === args.p_group_id && row.company_id === args.p_company_id);
      if (args.p_group_id && !group) return { data: null, error: { code: 'P0001', message: 'GROUP_NOT_FOUND' } };
      const taken = tables.company_groups.some(row => row.id !== group?.id && row.company_id === args.p_company_id && row.name.toLowerCase() === args.p_name.toLowerCase());
      if (taken) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      if (group) group.name = args.p_name;
      else { group = { id: `g${nextId++}`, company_id: args.p_company_id, name: args.p_name, created_by: args.p_actor_id }; tables.company_groups.push(group); }
      const before = tables.company_group_members.filter(member => member.group_id === group.id).map(member => member.user_id);
      tables.company_group_members = tables.company_group_members.filter(member => member.group_id !== group.id);
      tables.company_group_members.push(...ids.map(user_id => ({ group_id: group.id, user_id })));
      return { data: { id: group.id, added: ids.filter(id => !before.includes(id)) }, error: null };
    },
    from(name) {
      const filters = [];
      let action = 'select', payload = null;
      const matches = row => filters.every(([kind, key, value]) => kind === 'eq' ? row[key] === value : value.includes(row[key]));
      const withMembers = row => name === 'company_groups' ? { ...row, company_group_members: tables.company_group_members.filter(member => member.group_id === row.id) } : row;
      const run = () => {
        if (action === 'insert') {
          const rows = (Array.isArray(payload) ? payload : [payload]).map(row => ({ id: `g${nextId++}`, ...row }));
          if (name === 'company_groups' && rows.some(row => tables.company_groups.some(group => group.company_id === row.company_id && group.name.toLowerCase() === row.name.toLowerCase()))) {
            return { data: null, error: { code: '23505' } };
          }
          tables[name].push(...rows);
          return { data: rows, error: null };
        }
        if (action === 'update') { tables[name].filter(matches).forEach(row => Object.assign(row, payload)); return { data: null, error: null }; }
        if (action === 'delete') {
          const removed = tables[name].filter(matches);
          tables[name] = tables[name].filter(row => !matches(row));
          if (name === 'company_groups') tables.company_group_members = tables.company_group_members.filter(member => !removed.some(group => group.id === member.group_id));
          return { data: null, error: null };
        }
        return { data: tables[name].filter(matches).map(withMembers), error: null };
      };
      const query = {
        select: () => query, order: () => query,
        eq: (key, value) => { filters.push(['eq', key, value]); return query; },
        in: (key, values) => { filters.push(['in', key, values]); return query; },
        insert: rows => { action = 'insert'; payload = rows; return query; },
        update: patch => { action = 'update'; payload = patch; return query; },
        delete: () => { action = 'delete'; return query; },
        single: async () => { const result = run(); return { data: result.data?.[0] ?? null, error: result.error }; },
        maybeSingle: async () => { const result = run(); return { data: result.data?.[0] ?? null, error: result.error }; },
        then: resolve => resolve(run()),
      };
      return query;
    },
  };
  return db;
}

test('crea un grupo con personas de la empresa y les asigna enseguida los cursos no listados del grupo', async () => {
  const db = memoryDb();
  const group = await createCompanyGroupService(db).create(actor, { name: ' Recursos Humanos ', userIds: ['ana', 'ana', 'luis'] });
  assert.equal(group.name, 'Recursos Humanos');
  assert.deepEqual(group.member_ids.sort(), ['ana', 'luis']);
  const syncs = db.rpcCalls.filter(call => call.name !== 'save_company_group');
  assert.equal(db.rpcCalls.filter(call => call.name === 'save_company_group').length, 1, 'el grupo y sus miembros se guardan en una sola llamada');
  assert.deepEqual(syncs.map(call => call.args.p_user_id).sort(), ['ana', 'luis']);
  assert.ok(syncs.every(call => call.name === 'sync_mandatory_courses' && call.args.p_company_id === 'company'));
});

test('no acepta personas de otra empresa ni nombres repetidos', async () => {
  const service = createCompanyGroupService(memoryDb());
  await assert.rejects(service.create(actor, { name: 'Ventas', userIds: ['otra'] }), { code: 'GROUP_INVALID_MEMBERS' });
  await service.create(actor, { name: 'Ventas', userIds: [] });
  await assert.rejects(service.create(actor, { name: 'ventas', userIds: [] }), { code: 'GROUP_NAME_TAKEN' });
});

test('editar cambia nombre e integrantes; solo quien entra recibe los cursos; borrar quita el grupo', async () => {
  const db = memoryDb();
  const service = createCompanyGroupService(db);
  const { id } = await service.create(actor, { name: 'RH', userIds: ['ana'] });
  db.rpcCalls.length = 0;
  const updated = await service.update(actor, id, { name: 'Talento', userIds: ['luis'] });
  assert.equal(updated.name, 'Talento');
  assert.deepEqual(updated.member_ids, ['luis']);
  assert.deepEqual(db.rpcCalls.filter(call => call.name === 'sync_mandatory_courses').map(call => call.args.p_user_id), ['luis']);
  await service.remove(actor, id);
  assert.deepEqual((await service.list(actor)).groups, []);
});

test('un admin no puede editar ni borrar grupos de otra empresa', async () => {
  const db = memoryDb();
  db.tables.company_groups.push({ id: 'ajeno', company_id: 'other', name: 'Ajeno' });
  const service = createCompanyGroupService(db);
  await assert.rejects(service.update(actor, 'ajeno', { name: 'Mío', userIds: [] }), { code: 'GROUP_NOT_FOUND' });
  await assert.rejects(service.remove(actor, 'ajeno'), { code: 'GROUP_NOT_FOUND' });
  assert.equal(db.tables.company_groups.length, 1);
});
