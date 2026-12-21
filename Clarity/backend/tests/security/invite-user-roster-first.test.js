import { beforeEach, describe, expect, it, vi } from 'vitest';

const log = [];
let rosterError = null;

function table(name) {
  const chain = {
    upsert: () => { log.push(`upsert:${name}`); return Promise.resolve({ error: name === 'company_roster' ? rosterError : null }); },
    insert: () => { log.push(`insert:${name}`); return chain; },
    select: () => chain,
    update: () => chain,
    eq: () => chain,
    ilike: () => chain,
    lt: () => chain,
    single: async () => ({ data: { id: 'inv1', token: 't' }, error: null }),
    then: (resolve) => resolve({ data: [], error: null }),
  };
  return chain;
}
vi.mock('../../config/supabase.js', () => ({ supabase: { from: table } }));
vi.mock('../../config/env.js', () => ({ getAuthEnv: () => ({ APP_URL: 'http://localhost:5173' }) }));
vi.mock('../../config/workos.js', () => ({ getWorkosClient: () => ({ userManagement: { listOrganizationMemberships: async () => ({ data: [], listMetadata: {} }), listUsers: async () => ({ data: [] }) } }) }));
vi.mock('../../services/companies/companyLookup.js', () => ({ findCompanyId: async () => 'company-1' }));
vi.mock('../../services/people/userPosition.js', () => ({ findPositionId: async () => 'pos-1' }));
vi.mock('../../services/accountConflictService.js', () => ({ findEmailConflict: async () => null, isProviderInvitationRole: () => false }));
vi.mock('../../services/invitationEmailService.js', () => ({ sendInvitationEmail: vi.fn(async () => { log.push('email'); }) }));
vi.mock('../../services/diagnostic/assignment/index.js', () => ({ assignInBackground: vi.fn() }));

const { inviteUser } = await import('../../services/invitationService.js');
const input = { cedula: '123', name: 'Ana', cargo: 'Contador', email: 'ana@x.co', organizationId: 'org_1' };

describe('invitar a una persona guarda primero su nómina', () => {
  beforeEach(() => { log.length = 0; rosterError = null; vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('si no se puede guardar la nómina no se manda ninguna invitación ni correo', async () => {
    rosterError = { code: '23514' };
    const result = await inviteUser(input, { id: 'admin1' }, { id: 'company-1', name: 'Acme' });
    expect(result.ok).toBe(false);
    expect(log).toEqual(['upsert:company_roster']);
  });

  it('con la nómina guardada, la invitación se crea después', async () => {
    const result = await inviteUser(input, { id: 'admin1' }, { id: 'company-1', name: 'Acme' });
    expect(log[0]).toBe('upsert:company_roster');
    expect(log).toContain('insert:user_invitations');
    expect(log.indexOf('insert:user_invitations')).toBeGreaterThan(0);
    expect(result.ok).toBe(true);
  });
});
