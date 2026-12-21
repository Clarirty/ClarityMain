import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(async () => ({ error: null }));
const resolveProviderMemberPath = vi.fn();
const issueInvitation = vi.fn(async () => ({ ok: true }));

vi.mock('../../config/supabase.js', () => ({ supabase: { from: () => ({ insert }) } }));
vi.mock('../../config/workos.js', () => ({ getWorkosClient: vi.fn(), invalidateOrganizationsCache: vi.fn() }));
vi.mock('../../services/accountConflictService.js', () => ({ invalidateProviderPeople: vi.fn(), resolveProviderMemberPath: (...a) => resolveProviderMemberPath(...a) }));
vi.mock('../../services/invitationService.js', () => ({ expireStaleInvitations: vi.fn(), issueInvitation: (...a) => issueInvitation(...a) }));
vi.mock('../../services/providerService.js', () => ({ invalidateProviderAccess: vi.fn(), invalidateProviderCache: vi.fn() }));

const { addProviderMember, NEUTRAL_INVITE_FAILURE } = await import('../../services/providerAdminService.js');

const base = { provider: { id: 'p1', organizationId: 'org_p', name: 'Corp' }, email: 'x@y.co', name: 'X', role: 'instructor', invitedById: 'u1' };

describe('invitar a un profesor sin cruzar el límite entre organizaciones', () => {
  beforeEach(() => { insert.mockClear(); issueInvitation.mockClear(); resolveProviderMemberPath.mockReset(); });

  it.each(['team', 'company', 'provider_other', 'user', 'pending', 'not_signed_in'])('el jefe de un proveedor recibe un mensaje neutro si el correo está bloqueado por "%s"', async (kind) => {
    resolveProviderMemberPath.mockResolvedValue({ mode: 'blocked', kind, message: `mensaje específico de ${kind}` });
    const result = await addProviderMember({ ...base, external: true });
    expect(result).toEqual({ ok: false, error: NEUTRAL_INVITE_FAILURE });
    expect(JSON.stringify(result)).not.toContain(kind);
  });

  it('el jefe no puede dar acceso directo a quien ya tiene cuenta en otra organización', async () => {
    resolveProviderMemberPath.mockResolvedValue({ mode: 'grant', userId: 'u9', workosUserId: 'w9' });
    const result = await addProviderMember({ ...base, external: true });
    expect(result.ok).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it('el jefe sí ve que alguien ya es miembro de su propia corporación, y puede invitar a quien no tiene cuenta', async () => {
    resolveProviderMemberPath.mockResolvedValueOnce({ mode: 'blocked', kind: 'same_org', message: 'Esta persona ya es miembro de esta corporación.' });
    expect((await addProviderMember({ ...base, external: true })).error).toBe('Esta persona ya es miembro de esta corporación.');
    resolveProviderMemberPath.mockResolvedValueOnce({ mode: 'invite' });
    expect((await addProviderMember({ ...base, external: true })).ok).toBe(true);
    expect(issueInvitation).toHaveBeenCalledTimes(1);
  });

  it('el equipo de Clarity (no externo) conserva el acceso directo y los mensajes detallados', async () => {
    resolveProviderMemberPath.mockResolvedValueOnce({ mode: 'blocked', kind: 'company', message: 'Este correo ya pertenece a una empresa cliente.' });
    expect((await addProviderMember(base)).error).toContain('empresa cliente');
    resolveProviderMemberPath.mockResolvedValueOnce({ mode: 'grant', userId: 'u9', workosUserId: 'w9' });
    const granted = await addProviderMember(base);
    expect(granted).toEqual({ ok: true, accessGranted: true });
    expect(insert).toHaveBeenCalledWith({ provider_id: 'p1', user_id: 'u9', role: 'instructor' });
  });
});
