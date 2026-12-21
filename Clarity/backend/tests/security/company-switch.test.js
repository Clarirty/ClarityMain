import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates = [];
let existingUser;
let remainingMemberships;

function table(name) {
  const ctx = { name, op: 'select', values: null };
  const chain = {
    select: () => chain,
    update: (values) => { ctx.op = 'update'; ctx.values = values; return chain; },
    ilike: () => chain,
    eq: (col, val) => { ctx.eq = [col, val]; return chain; },
    maybeSingle: async () => {
      if (name === 'companies') return { data: { id: 'company-B' }, error: null };
      if (name === 'users') return { data: existingUser, error: null };
      return { data: null, error: null };
    },
    then: (resolve) => { if (ctx.op === 'update') updates.push({ table: name, values: ctx.values }); resolve({ data: null, error: null }); },
  };
  return chain;
}

const workos = {
  userManagement: {
    getOrganizationMembership: vi.fn(async () => ({ id: 'om1', organizationId: 'org_A', userId: 'w1' })),
    deleteOrganizationMembership: vi.fn(async () => {}),
    listOrganizationMemberships: vi.fn(async () => ({ data: remainingMemberships })),
  },
};
vi.mock('../../config/supabase.js', () => ({ supabase: { from: table } }));
vi.mock('../../config/workos.js', () => ({ getWorkosClient: () => workos }));
vi.mock('../../middleware/requireAdmin.js', () => ({ invalidateAdminMembership: vi.fn() }));
vi.mock('../../services/identityService.js', () => ({ invalidateAccountStatus: vi.fn() }));
vi.mock('../../services/invitationService.js', () => ({ invalidateCompanyMembers: vi.fn() }));

const { linkLmsUser } = await import('../../services/lmsSyncService.js');
const membership = await import('../../services/membershipService.js');

describe('cambio de empresa de una persona', () => {
  beforeEach(() => { updates.length = 0; });

  it('invitada a otra empresa, su fila pasa a la nueva y rehace cargo y onboarding', async () => {
    existingUser = { id: 'u1', company_id: 'company-A' };
    await linkLmsUser({ email: 'p@x.co', fullName: 'P', workosUserId: 'w1', workosOrganizationId: 'org_B' });
    expect(updates).toHaveLength(1);
    expect(updates[0].values).toMatchObject({ workos_user_id: 'w1', company_id: 'company-B', position_id: null, selected_position_id: null, position_status: 'pending', onboarding_completed: false });
  });

  it('si ya era de esa empresa no toca su cargo ni su onboarding', async () => {
    existingUser = { id: 'u1', company_id: 'company-B' };
    await linkLmsUser({ email: 'p@x.co', fullName: 'P', workosUserId: 'w1', workosOrganizationId: 'org_B' });
    expect(updates[0].values).toEqual({ workos_user_id: 'w1' });
  });

  it('sin empresa previa solo se le asigna la nueva', async () => {
    existingUser = { id: 'u1', company_id: null };
    await linkLmsUser({ email: 'p@x.co', fullName: 'P', workosUserId: 'w1', workosOrganizationId: 'org_B' });
    expect(updates[0].values).toEqual({ workos_user_id: 'w1', company_id: 'company-B' });
  });

  it('al quitarle su última membresía deja de pertenecer a la empresa', async () => {
    remainingMemberships = [];
    const result = await membership.deleteMembership('om1', 'org_A');
    expect(result.ok).toBe(true);
    expect(updates.find((u) => u.table === 'users').values).toMatchObject({ company_id: null, position_id: null, onboarding_completed: false });
  });

  it('si aún le quedan membresías en otro lado no se le suelta la empresa', async () => {
    remainingMemberships = [{ id: 'om2' }];
    await membership.deleteMembership('om1', 'org_A');
    expect(updates.filter((u) => u.table === 'users')).toHaveLength(0);
  });
});
