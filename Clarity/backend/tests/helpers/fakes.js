import { vi } from 'vitest';

export const state = {
  auth: null,
  identity: null,
  tables: {},
  storageFiles: new Map(),
  defaultResult: { data: null, error: null },
  queries: [],
  adminMemberships: [],
  orgMembers: {},
  userMemberships: {},
  membershipById: {},
  providerMemberships: [],
  organizations: [],
  session: {},
  authResponse: null,
  authError: null,
};

export const workosSpies = {
  deleteOrganization: vi.fn(async () => undefined),
  deleteMembership: vi.fn(async () => undefined),
  deactivateMembership: vi.fn(async () => undefined),
  reactivateMembership: vi.fn(async () => undefined),
  updateMembership: vi.fn(async () => ({ userId: 'u_member' })),
  createMembership: vi.fn(async () => ({ id: 'om_new' })),
  revokeSession: vi.fn(async () => undefined),
  authenticateWithCode: vi.fn(async () => {
    if (state.authError) throw state.authError;
    return state.authResponse;
  }),
  saveWorkosSession: vi.fn(async () => undefined),
  deleteUser: vi.fn(async () => undefined),
  getUser: vi.fn(async (id) => ({ id, email: `${id}@client.test` })),
};

export function resetState() {
  state.auth = null;
  state.identity = null;
  state.tables = {};
  state.storageFiles = new Map();
  state.defaultResult = { data: null, error: null };
  state.queries = [];
  state.rpcCalls = [];
  state.adminMemberships = [];
  state.orgMembers = {};
  state.userMemberships = {};
  state.membershipById = {};
  state.providerMemberships = [];
  state.organizations = [];
  state.session = { save: async () => {}, destroy: () => {} };
  state.authResponse = { user: { id: 'u_google', email: 'ana@client.test', firstName: 'Ana', lastName: 'Pérez' } };
  state.authError = null;
  Object.values(workosSpies).forEach((spy) => spy.mockClear());
}

function queryBuilder(table) {
  const record = { table, ops: [] };
  state.queries.push(record);
  const raw = state.tables[table] ?? state.defaultResult;
  const builder = new Proxy(
    {},
    {
      get(_target, prop) {
        // `state.tables[tabla]` puede ser una función (consulta) => resultado, para
        // simular respuestas distintas según la operación (select, update, delete...).
        if (prop === 'then') {
          return (resolve, reject) => Promise.resolve(typeof raw === 'function' ? raw(record) : raw).then(resolve, reject);
        }
        return (...args) => {
          record.ops.push([prop, args]);
          return builder;
        };
      },
    }
  );
  return builder;
}

// `rpc(nombre, argumentos)`: responde con `state.tables['rpc:nombre']` (o una función de los argumentos) y deja constancia en `state.rpcCalls`.
function rpc(name, args) {
  (state.rpcCalls ??= []).push({ name, args });
  const raw = state.tables[`rpc:${name}`] ?? state.defaultResult;
  return Promise.resolve(typeof raw === 'function' ? raw(args) : raw);
}

export const fakeSupabase = {
  from: (table) => queryBuilder(table), rpc,
  storage: { from: () => ({
    upload: async (path, bytes) => { state.storageFiles.set(path, Buffer.from(bytes)); return { error: null }; },
    download: async path => ({ data: state.storageFiles.has(path) ? new Blob([state.storageFiles.get(path)]) : null, error: state.storageFiles.has(path) ? null : { message: 'No existe' } }),
    remove: async paths => { paths.forEach(path => state.storageFiles.delete(path)); return { error: null }; },
  }) },
};

export function queriesOn(table, operation) {
  return state.queries.filter((q) => q.table === table && q.ops.some(([name]) => name === operation));
}

export function insertedPayload(table) {
  const query = queriesOn(table, 'insert')[0];
  const call = query?.ops.find(([name]) => name === 'insert');
  return call ? call[1][0][0] : null;
}

export const hasOp = (query, operation) => query.ops.some(([name]) => name === operation);

export function hasIn(query, column, values) {
  return query.ops.some(
    ([name, args]) => name === 'in' && args[0] === column && JSON.stringify([...args[1]].sort()) === JSON.stringify([...values].sort())
  );
}

export function updatedPayload(table) {
  const call = queriesOn(table, 'update')[0]?.ops.find(([name]) => name === 'update');
  return call ? call[1][0] : null;
}

export function hasFilter(query, column, value) {
  return query.ops.some(([name, args]) => name === 'eq' && args[0] === column && args[1] === value);
}

// Una página de un listado de WorkOS: `limit` elementos desde el cursor `after`, con el cursor de la siguiente.
// Las listas cortas (todas las de las pruebas antiguas) salen enteras y sin cursor, como antes.
function pageOf(list, { limit = Infinity, after } = {}) {
  const start = after ? list.findIndex((item) => item.id === after) + 1 : 0;
  const data = list.slice(start, start + limit);
  return { data, listMetadata: { after: start + limit < list.length ? data.at(-1).id : null } };
}

export const fakeWorkos = {
  userManagement: {
    listOrganizationMemberships: async (params = {}) => {
      if (params.userId && params.organizationId === 'org_internal') return { data: state.adminMemberships };
      if (params.userId && !params.organizationId) return { data: state.userMemberships[params.userId] ?? [] };
      if (params.userId && params.organizationId) return { data: state.providerMemberships };
      if (params.organizationId && !params.userId) return pageOf(state.orgMembers[params.organizationId] ?? [], params);
      return { data: [] };
    },
    getOrganizationMembership: async (id) => {
      if (!state.membershipById[id]) throw Object.assign(new Error('membership not found'), { status: 404 });
      return state.membershipById[id];
    },
    deleteOrganizationMembership: (...args) => workosSpies.deleteMembership(...args),
    deactivateOrganizationMembership: (...args) => workosSpies.deactivateMembership(...args),
    reactivateOrganizationMembership: (...args) => workosSpies.reactivateMembership(...args),
    updateOrganizationMembership: (...args) => workosSpies.updateMembership(...args),
    deleteUser: (...args) => workosSpies.deleteUser(...args),
    getUser: (...args) => workosSpies.getUser(...args),
    createOrganizationMembership: (...args) => workosSpies.createMembership(...args),
    revokeSession: (...args) => workosSpies.revokeSession(...args),
    authenticateWithCode: (...args) => workosSpies.authenticateWithCode(...args),
    getAuthorizationUrl: (params) => `https://workos.test/authorize?state=${encodeURIComponent(params.state ?? '')}`,
    getJwksUrl: () => 'http://localhost/jwks',
  },
  organizations: {
    deleteOrganization: (...args) => workosSpies.deleteOrganization(...args),
  },
};

export const authAs = {
  admin: () => {
    state.auth = { kind: 'workos', userId: 'user_admin', organizationId: 'org_internal', user: { email: 'admin@clarity.test' } };
    state.adminMemberships = [{ id: 'om_admin', role: { slug: 'admin' } }];
    state.identity = { id: 'u_dev', role: 'Developer', isClarityTeam: true, accountStatus: 'active' };
  },
  companyAdmin: () => {
    state.auth = { kind: 'workos', userId: 'user_cadmin', organizationId: 'org_client', user: { email: 'boss@client.test' } };
    state.identity = { id: 'u_adm', role: 'Admin', accountStatus: 'active', company_id: 'c1', companyOrganizationId: 'org_client' };
  },
  employee: () => {
    state.auth = { kind: 'workos', userId: 'user_emp', organizationId: 'org_client', user: { email: 'emp@client.test' } };
    state.identity = { id: 'u_emp', role: 'Usuario', accountStatus: 'active', company_id: 'c1', companyOrganizationId: 'org_client' };
  },
  provider: () => {
    state.auth = { kind: 'workos', userId: 'user_prov', organizationId: 'org_prov', user: { email: 'prof@provider.test' } };
    state.identity = { id: 'u_prov', role: 'Provider', accountStatus: 'active' };
  },
};
