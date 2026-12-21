import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../services/providerService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveProviderContext: async () => ({ providerId: 'p1', providerStatus: 'active', organizationId: 'org_prov', providerRole: 'owner' }),
  resolveProviderTableAccess: async () => null,
}));

import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const BAD = ['zzz', '123', '%00'];

describe('ids mal formados en las rutas de administración: 404 y no 500', () => {
  beforeEach(() => { authAs.admin(); });

  it('proveedores, usuarios, invitaciones y cargos', async () => {
    const cases = [
      ['patch', '/api/admin/providers/%s/status', { status: 'active' }],
      ['post', '/api/admin/providers/%s/resend-invitation', {}],
      ['get', '/api/admin/users/%s'],
      ['delete', '/api/admin/admins/invitations/%s'],
      ['delete', '/api/admin/companies/org_x/invitations/%s'],
      ['delete', '/api/admin/companies/org_x/positions/%s'],
    ];
    for (const [method, template, body] of cases) {
      for (const bad of BAD) {
        const path = template.replace(/%s/g, bad === '%00' ? '%2500' : bad);
        const req = request(app)[method](path);
        const res = await (body ? req.send(body) : req);
        expect(res.status, `${method} ${path}`).toBe(404);
        expect(res.headers['content-type']).toMatch(/json/);
      }
    }
  });
});

describe('tickets: empresa inexistente y errores internos', () => {
  beforeEach(() => { authAs.admin(); });
  const body = { title: 'Hola', description: 'Algo pasa' };

  it('una empresa que no existe responde 404 con código propio', async () => {
    state.tables.companies = { data: null, error: null };
    const res = await request(app).post('/api/tickets').send({ ...body, company_id: '00000000-0000-4000-8000-000000000999' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('COMPANY_NOT_FOUND');
  });

  it('un company_id que no es uuid responde 404 sin consultar la base', async () => {
    const res = await request(app).post('/api/tickets').send({ ...body, company_id: 'no-es-uuid' });
    expect(res.status).toBe(404);
  });

  it('un error interno de la base no muestra su código de Postgres', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    state.tables.companies = { data: { id: '1' }, error: null };
    state.tables.support_tickets = { data: null, error: Object.assign(new Error('violates foreign key'), { code: '23503' }) };
    // Cuerpo distinto al de la prueba anterior: la idempotencia devuelve la respuesta guardada de una petición idéntica.
    const res = await request(app).post('/api/tickets').send({ title: 'Otro', description: 'Falla la base', company_id: '00000000-0000-4000-8000-000000000998' });
    expect(res.status).toBe(500);
    expect(res.body.code).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('23503');
    log.mockRestore();
  });
});

describe('proveedor: invitar a un instructor con un correo larguísimo', () => {
  it('un correo de más de 254 caracteres responde 400 antes de llegar a WorkOS', async () => {
    authAs.provider();
    state.providerMemberships = [{ id: 'om_p' }];
    const email = `${'a'.repeat(250)}@x.test`;
    const res = await request(app).post('/api/provider/team/invitations').send({ name: 'Persona Prueba', email });
    expect(res.status).toBe(400);
  });
});
