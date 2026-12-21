import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/providerService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveProviderContext: async () => ({ providerId: 'p1', providerStatus: 'active', organizationId: 'org_prov', providerRole: 'owner' }),
  resolveProviderTableAccess: async () => null,
}));

import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const POSITION = '00000000-0000-4000-8000-0000000000a2';
const COURSE = '00000000-0000-4000-8000-0000000000c1';

// Código que acompaña a las restricciones del script db/migrations/0001_revision_final.sql.
describe('script 0001: la app traduce lo que la base rechaza', () => {
  it('DAT-10 · borrar un cargo con personas responde 409 con un mensaje claro (no 500)', async () => {
    authAs.admin();
    state.organizations = [{ id: 'org_client', name: 'Cliente' }];
    state.tables.companies = { data: { id: 'c1' }, error: null };
    state.tables.company_positions = { data: null, error: { code: '23503', message: 'violates foreign key constraint "users_position_fkey"' } };
    const res = await request(app).delete(`/api/admin/companies/org_client/positions/${POSITION}`);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/personas con este cargo/);
  });

  it('PRV-01 · si dos peticiones piden "versión nueva" a la vez, la segunda recibe 409 (no 500)', async () => {
    authAs.provider();
    state.providerMemberships = [{ id: 'om_p' }];
    state.tables.course_catalog = { data: { id: COURSE, provider_id: 'p1', created_by: 'u_prov', title: 'C', version: '1.0', status: 'published', review_status: 'approved', content_blocks: [] }, error: null };
    // La revisión previa no ve versión abierta; el índice único rechaza el insert de la segunda.
    state.tables.courses = (record) => (record.ops.some(([op]) => op === 'insert')
      ? { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "courses_one_open_version_key"' } }
      : { data: [], error: null });
    const res = await request(app).post(`/api/provider/courses/${COURSE}/new-version`);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/versión nueva/);
  });
});
