import { describe, expect, it } from 'vitest';
import { state } from '../helpers/fakes.js';

// getAllMemberships lee las membresías de cada empresa en WorkOS: con más de 100 miembros no debe quedarse en la primera página.
const { getAllMemberships } = await import('../../services/workosDataService.js');

const members = (organizationId, count) =>
  Array.from({ length: count }, (_, index) => ({ id: `${organizationId}_m${String(index).padStart(3, '0')}`, userId: `${organizationId}_u${index}`, organizationId, status: 'active', role: { slug: 'member' } }));

describe('listados de WorkOS con más de 100 elementos', () => {
  it('las membresías de una empresa grande llegan completas, no solo las primeras 100', async () => {
    state.organizations = [{ id: 'org_grande' }, { id: 'org_chica' }];
    state.orgMembers = { org_grande: members('org_grande', 230), org_chica: members('org_chica', 3) };
    const all = await getAllMemberships({});
    expect(all.filter((membership) => membership.organizationId === 'org_grande')).toHaveLength(230);
    expect(all.filter((membership) => membership.organizationId === 'org_chica')).toHaveLength(3);
    expect(new Set(all.map((membership) => membership.id)).size).toBe(233);
  });

  it('una empresa con exactamente 100 miembros llega completa y sin repetidos', async () => {
    state.organizations = [{ id: 'org_cien' }];
    state.orgMembers = { org_cien: members('org_cien', 100) };
    const all = await getAllMemberships({});
    expect(all).toHaveLength(100);
    expect(new Set(all.map((membership) => membership.id)).size).toBe(100);
  });
});
