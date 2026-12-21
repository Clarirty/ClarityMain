import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetState, state, insertedPayload, queriesOn } from '../helpers/fakes.js';

const { getProviderByOrganization, resolveProviderTableAccess, invalidateProviderCache, invalidateProviderAccess } = await import('../../services/providerService.js');
const { createProviderCourseVersion } = await import('../../services/providerCourseService.js');

beforeEach(() => { resetState(); invalidateProviderCache(); invalidateProviderAccess(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('un fallo pasajero no se guarda como «sin acceso» (PRV-06)', () => {
  it('el proveedor se vuelve a leer en la siguiente petición tras un error', async () => {
    state.tables.providers = { data: null, error: { message: 'timeout' } };
    expect(await getProviderByOrganization('org_1')).toBeNull();
    state.tables.providers = { data: { id: 'p1', name: 'Prov', status: 'active', workos_organization_id: 'org_1' }, error: null };
    expect(await getProviderByOrganization('org_1')).toMatchObject({ id: 'p1' });
  });

  it('el acceso por tabla se vuelve a leer tras un error', async () => {
    const auth = { kind: 'workos', userId: 'user_1' };
    state.tables.provider_members = { data: null, error: { message: 'timeout' } };
    expect(await resolveProviderTableAccess(auth)).toBeNull();
    state.tables.provider_members = { data: { role: 'owner', provider_id: 'p1', providers: { name: 'Prov', status: 'active', workos_organization_id: 'org_1' } }, error: null };
    expect(await resolveProviderTableAccess(auth)).toMatchObject({ providerId: 'p1', providerRole: 'owner' });
  });
});

describe('la versión nueva de un curso conserva el plazo (PRV-04)', () => {
  it('copia due_days del curso aprobado', async () => {
    const source = { provider_id: 'p1', created_by: 'u1', title: 'C', description: 'd', level: null, version: '1.0', content_blocks: [], competencies: [], thumbnail_url: null, duration_hours: 2, due_days: 30, status: 'published', review_status: 'approved' };
    state.tables.course_catalog = { data: source, error: null };
    state.tables.courses = { data: { id: 'c1', provider_id: 'p1', created_by: 'u1', review_status: 'approved', content_blocks: [], due_days: 30 }, error: null };
    await createProviderCourseVersion({ providerId: 'p1', lmsUserId: 'u1' }, 'c1', { id: 'a', name: 'A' });
    const selects = queriesOn('course_catalog', 'select').flatMap((q) => q.ops.filter(([n]) => n === 'select').map(([, a]) => String(a[0])));
    expect(selects.some((columns) => columns.includes('due_days') && columns.includes('content_blocks') && columns.includes('review_status') && columns.includes('thumbnail_url'))).toBe(true);
    expect(insertedPayload('courses')).toMatchObject({ due_days: 30, version: '1.1', review_status: 'draft' });
  });
});
