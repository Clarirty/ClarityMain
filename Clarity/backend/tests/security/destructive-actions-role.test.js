import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { invalidateAdminMembership } from '../../middleware/requireAdmin.js';
import { authAs, state, workosSpies } from '../helpers/fakes.js';

const EXAM = '33333333-3333-4333-8333-333333333333';
const TEMPLATE = '44444444-4444-4444-8444-444444444444';
const COURSE = '55555555-5555-4555-8555-555555555555';
const COMPANY = '66666666-6666-4666-8666-666666666666';

// Acciones que destruyen o quitan acceso: solo las puede hacer el rol `admin` del equipo de Clarity.
const DESTRUCTIVE = [
  ['patch', '/api/admin/companies/org_client/admins-train'],
  ['delete', '/api/tickets/00000000-0000-4000-8000-00000000a001'],
  ['delete', '/api/admin/companies/org_client'],
  ['delete', '/api/admin/users/u_client'],
  ['patch', '/api/admin/admins/om_other/deactivate'],
  ['delete', '/api/admin/admins/om_other'],
  ['delete', `/api/laboratory/exams/${EXAM}`],
  ['delete', `/api/templates/${TEMPLATE}`],
  ['delete', '/api/admin/companies/org_client/invitations/00000000-0000-4000-8000-0000000000a1'],
  ['patch', '/api/admin/companies/org_client/members/om_c/role'],
  ['delete', '/api/admin/companies/org_client/members/om_c'],
  ['delete', '/api/admin/companies/org_client/positions/00000000-0000-4000-8000-0000000000a2'],
  ['delete', '/api/taxonomy/5'],
  ['post', '/api/taxonomy/bulk-delete'],
  ['post', '/api/taxonomy/replace'],
  ['delete', '/api/admin/admins/invitations/00000000-0000-4000-8000-0000000000a1'],
  ['patch', '/api/admin/admins/om_other/reactivate'],
  ['patch', '/api/admin/companies/org_client/status'],
  ['patch', '/api/admin/companies/org_client/members/om_c/deactivate'],
  ['patch', '/api/admin/providers/prov_1/status'],
  ['post', '/api/admin/admins/invitations'],
  ['delete', `/api/courses/${COURSE}`],
  ['put', `/api/courses/companies/${COMPANY}/limit`],
  // Aprobar o rechazar un curso de proveedor lo publica para todas las empresas.
  ['patch', `/api/courses/${COURSE}/review`],
  ['post', `/api/courses/${COURSE}/claim`],
  ['post', `/api/courses/${COURSE}/release`],
  ['patch', '/api/admin/companies/org_client/members/om_c/reactivate'],
];

beforeEach(() => {
  invalidateAdminMembership();
  authAs.admin();
  state.organizations = [{ id: 'org_client', name: 'Cliente' }];
  state.membershipById = { om_other: { id: 'om_other', organizationId: 'org_internal', userId: 'u_other', status: 'active' } };
});

describe('las acciones destructivas del equipo exigen el rol admin', () => {
  it.each(DESTRUCTIVE)('un miembro sin rol admin recibe 403 en %s %s', async (method, url) => {
    state.adminMemberships = [{ id: 'om_member', role: { slug: 'member' } }];
    const res = await request(app)[method](url);
    expect(res.status).toBe(403);
    expect(workosSpies.deleteOrganization).not.toHaveBeenCalled();
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
    expect(workosSpies.deleteMembership).not.toHaveBeenCalled();
    expect(workosSpies.deactivateMembership).not.toHaveBeenCalled();
  });

  it.each(DESTRUCTIVE)('un miembro sin rol (null) también recibe 403 en %s %s', async (method, url) => {
    state.adminMemberships = [{ id: 'om_member' }];
    expect((await request(app)[method](url)).status).toBe(403);
  });

  it('el rol admin sigue pudiendo, y un miembro sigue pudiendo leer', async () => {
    expect((await request(app).delete('/api/admin/companies/org_client')).status).toBe(200);
    state.adminMemberships = [{ id: 'om_member', role: { slug: 'member' } }];
    expect((await request(app).get('/api/admin/companies/org_client/members')).status).not.toBe(403);
  });

  it('quitarle el acceso al equipo a alguien se nota al instante, no un minuto después', async () => {
    state.adminMemberships = [{ id: 'om_me', role: { slug: 'admin' } }, { id: 'om_other', role: { slug: 'admin' } }];
    expect((await request(app).get('/api/admin/companies/org_client/members')).status).not.toBe(403); // queda en la memoria corta
    state.membershipById.om_c = { id: 'om_c', organizationId: 'org_client', userId: 'u_c', status: 'active' };
    state.adminMemberships = []; // WorkOS ya no la muestra como miembro del equipo
    await request(app).patch('/api/admin/companies/org_client/members/om_c/deactivate'); // todo cambio de membresías pasa por su servicio
    expect((await request(app).get('/api/admin/companies/org_client/members')).status).toBe(403);
  });
});

describe('DEV-06: un miembro sin rol admin no averigua qué empresas existen', () => {
  it('acción solo-admin sobre una empresa inexistente: 403 para el miembro, 404 para el admin', async () => {
    state.adminMemberships = [{ id: 'om_member', role: { slug: 'member' } }];
    expect((await request(app).delete('/api/admin/companies/org_NOEXISTE')).status).toBe(403);
    expect((await request(app).delete('/api/admin/companies/org_client')).status).toBe(403);
    invalidateAdminMembership();
    state.adminMemberships = [{ id: 'om_admin', role: { slug: 'admin' } }];
    expect((await request(app).delete('/api/admin/companies/org_NOEXISTE')).status).toBe(404);
  });

  it('una acción que el miembro sí puede hacer sigue dando 404 sobre una empresa inexistente', async () => {
    state.adminMemberships = [{ id: 'om_member', role: { slug: 'member' } }];
    expect((await request(app).get('/api/admin/companies/org_NOEXISTE/members')).status).toBe(404);
  });
});

describe('ids mal formados y rol: el 403 va antes que el 404', () => {
  it('un miembro recibe 403 (y el admin 404) en una acción solo-admin con un id que no es uuid', async () => {
    state.adminMemberships = [{ id: 'om_member', role: { slug: 'member' } }];
    expect((await request(app).patch('/api/admin/providers/zzz/status').send({ status: 'active' })).status).toBe(403);
    invalidateAdminMembership();
    state.adminMemberships = [{ id: 'om_admin', role: { slug: 'admin' } }];
    expect((await request(app).patch('/api/admin/providers/zzz/status').send({ status: 'active' })).status).toBe(404);
  });
});
