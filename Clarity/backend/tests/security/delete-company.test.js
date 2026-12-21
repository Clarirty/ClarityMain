import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let failOn = null;

function builder(table) {
  const ctx = { table, op: 'select' };
  const chain = {
    select: () => chain,
    update: () => { ctx.op = 'update'; return chain; },
    delete: () => { ctx.op = 'delete'; return chain; },
    eq: () => chain,
    maybeSingle: async () => ({ data: { id: 'company-1' }, error: null }),
    then: (resolve) => {
      calls.push(`${ctx.op}:${table}`);
      resolve({ data: null, error: failOn === `${ctx.op}:${table}` ? new Error('fallo simulado') : null });
    },
  };
  return chain;
}

const workos = {
  userManagement: { listOrganizationMemberships: vi.fn(async () => ({ data: [], listMetadata: {} })) },
  organizations: { deleteOrganization: vi.fn(async () => { calls.push('workos:deleteOrganization'); }) },
};

vi.mock('../../config/supabase.js', () => ({ supabase: { from: builder } }));
vi.mock('../../config/workos.js', () => ({
  getWorkosClient: () => workos,
  getCachedOrganizations: vi.fn(),
  invalidateOrganizationsCache: vi.fn(),
}));
vi.mock('../../services/membershipService.js', () => ({ deleteMembership: vi.fn() }));
vi.mock('../../services/identityService.js', () => ({ invalidateAccountStatus: vi.fn() }));
vi.mock('../../services/accountConflictService.js', () => ({ findEmailConflict: vi.fn() }));
vi.mock('../../services/lmsSyncService.js', () => ({ createLmsCompany: vi.fn() }));
vi.mock('../../services/invitationService.js', () => ({ inviteCompanyAdmin: vi.fn() }));
vi.mock('../../services/workosDataService.js', () => ({ getAllMemberships: vi.fn() }));

const { deleteCompany } = await import('../../services/companyAdminService.js');

describe('deleteCompany', () => {
  beforeEach(() => { calls.length = 0; failOn = null; vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('desvincula tickets y cuentas, borra la fila y deja la organización de WorkOS para el final', async () => {
    const result = await deleteCompany('org_1');
    expect(result.ok).toBe(true);
    expect(calls).toEqual(['update:support_tickets', 'update:users', 'delete:companies', 'workos:deleteOrganization']);
  });

  it.each(['update:support_tickets', 'update:users'])('si falla %s no borra la empresa ni la organización', async (step) => {
    failOn = step;
    const result = await deleteCompany('org_1');
    expect(result.ok).toBe(false);
    expect(calls).not.toContain('delete:companies');
    expect(calls).not.toContain('workos:deleteOrganization');
  });

  it('si falla el borrado de la fila no toca la organización de WorkOS', async () => {
    failOn = 'delete:companies';
    const result = await deleteCompany('org_1');
    expect(result.ok).toBe(false);
    expect(calls).not.toContain('workos:deleteOrganization');
  });
});
