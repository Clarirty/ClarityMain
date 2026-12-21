import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, hasFilter, queriesOn, state, workosSpies } from '../helpers/fakes.js';

const CLIENT = 'org_client';

beforeEach(() => {
  authAs.admin();
  state.organizations = [{ id: CLIENT, name: 'Cliente' }];
});

describe('H-02 el router de empresas solo opera sobre empresas cliente', () => {
  it.each(['org_internal', 'org_provider', 'org_inexistente'])('DELETE /companies/%s responde 404 y no borra nada', async (orgId) => {
    const res = await request(app).delete(`/api/admin/companies/${orgId}`);
    expect(res.status).toBe(404);
    expect(workosSpies.deleteOrganization).not.toHaveBeenCalled();
    expect(workosSpies.deleteMembership).not.toHaveBeenCalled();
  });

  it.each([
    ['patch', '/status', { status: 'inactive' }],
    ['patch', '/admins-train', { enabled: true }],
    ['put', '/context', {}],
    ['get', '/context', undefined],
    ['get', '/members', undefined],
    ['get', '/invitations', undefined],
    ['get', '/positions', undefined],
  ])('%s /companies/org_internal%s responde 404', async (method, suffix, body) => {
    const res = await request(app)[method](`/api/admin/companies/org_internal${suffix}`).send(body);
    expect(res.status).toBe(404);
  });

  it('borra una empresa cliente existente (el flujo legítimo sigue funcionando)', async () => {
    const res = await request(app).delete(`/api/admin/companies/${CLIENT}`);
    expect(res.status).toBe(200);
    expect(workosSpies.deleteOrganization).toHaveBeenCalledWith(CLIENT);
  });
});

describe('H-02 las membresías deben pertenecer a la empresa de la URL', () => {
  beforeEach(() => {
    state.membershipById = {
      om_internal: { id: 'om_internal', organizationId: 'org_internal', userId: 'u_admin' },
      om_member: { id: 'om_member', organizationId: CLIENT, userId: 'u_member' },
    };
  });

  it('no suspende una membresía de la organización interna usando una empresa cliente', async () => {
    const res = await request(app).patch(`/api/admin/companies/${CLIENT}/members/om_internal/deactivate`);
    expect(res.status).toBe(404);
    expect(workosSpies.deactivateMembership).not.toHaveBeenCalled();
  });

  it('no reactiva, cambia de rol ni elimina membresías ajenas', async () => {
    const reactivate = await request(app).patch(`/api/admin/companies/${CLIENT}/members/om_internal/reactivate`);
    const role = await request(app).patch(`/api/admin/companies/${CLIENT}/members/om_internal/role`).send({ roleSlug: 'member' });
    const remove = await request(app).delete(`/api/admin/companies/${CLIENT}/members/om_internal`);
    expect([reactivate.status, role.status, remove.status]).toEqual([404, 404, 404]);
    expect(workosSpies.reactivateMembership).not.toHaveBeenCalled();
    expect(workosSpies.updateMembership).not.toHaveBeenCalled();
    expect(workosSpies.deleteMembership).not.toHaveBeenCalled();
  });

  it('una membresía de esa empresa sí se puede suspender', async () => {
    const res = await request(app).patch(`/api/admin/companies/${CLIENT}/members/om_member/deactivate`);
    expect(res.status).toBe(200);
    expect(workosSpies.deactivateMembership).toHaveBeenCalledWith('om_member');
  });

  it('una membresía inexistente responde 404', async () => {
    const res = await request(app).patch(`/api/admin/companies/${CLIENT}/members/om_nope/deactivate`);
    expect(res.status).toBe(404);
  });
});

describe('H-02 cargos e invitaciones se filtran por empresa', () => {
  it('eliminar un cargo exige que sea de la empresa de la URL', async () => {
    state.tables.companies = { data: { id: 'co_client' }, error: null };
    const res = await request(app).delete(`/api/admin/companies/${CLIENT}/positions/00000000-0000-4000-8000-0000000000a2`);
    expect(res.status).toBe(200);
    expect(queriesOn('companies', 'select').some((lookup) => hasFilter(lookup, 'workos_organization_id', CLIENT))).toBe(true);
    const [query] = queriesOn('company_positions', 'delete');
    expect(hasFilter(query, 'id', '00000000-0000-4000-8000-0000000000a2')).toBe(true);
    expect(hasFilter(query, 'company_id', 'co_client')).toBe(true);
  });

  it('revocar una invitación exige que sea de la empresa de la URL', async () => {
    const res = await request(app).delete(`/api/admin/companies/${CLIENT}/invitations/00000000-0000-4000-8000-0000000000a1`);
    expect(res.status).toBe(200);
    const [query] = queriesOn('user_invitations', 'update');
    expect(hasFilter(query, 'id', '00000000-0000-4000-8000-0000000000a1')).toBe(true);
    expect(hasFilter(query, 'workos_organization_id', CLIENT)).toBe(true);
  });

  it('revocar una invitación del equipo interno solo alcanza invitaciones de esa organización', async () => {
    const res = await request(app).delete('/api/admin/admins/invitations/00000000-0000-4000-8000-0000000000a1');
    expect(res.status).toBe(200);
    const [query] = queriesOn('user_invitations', 'update');
    expect(hasFilter(query, 'workos_organization_id', 'org_internal')).toBe(true);
  });
});

describe('H-03 borrado de usuarios', () => {
  beforeEach(() => {
    state.tables.providers = { data: [], error: null };
  });

  it('no permite borrar a un miembro del equipo interno', async () => {
    state.userMemberships.u_team = [{ id: 'om_t', organizationId: 'org_internal' }];
    const res = await request(app).delete('/api/admin/users/u_team');
    expect(res.status).toBe(422);
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
  });

  it('no permite borrar a una persona de una corporación proveedora', async () => {
    state.tables.providers = { data: [{ workos_organization_id: 'org_provider' }], error: null };
    state.userMemberships.u_prof = [{ id: 'om_p', organizationId: 'org_provider' }];
    const res = await request(app).delete('/api/admin/users/u_prof');
    expect(res.status).toBe(422);
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
  });

  it('no permite borrar a quien tiene acceso de proveedor por tabla (provider_members)', async () => {
    state.userMemberships.u_table = [{ id: 'om_c', organizationId: CLIENT }];
    state.tables.provider_members = { data: [{ id: 'pm_1' }], error: null };
    const res = await request(app).delete('/api/admin/users/u_table');
    expect(res.status).toBe(422);
    expect(res.body.error).toContain('proveedor');
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
    expect(queriesOn('users', 'delete')).toHaveLength(0);
    const [lookup] = state.queries.filter((query) => query.table === 'provider_members');
    expect(hasFilter(lookup, 'users.workos_user_id', 'u_table')).toBe(true);
  });

  it('si no puede revisar el acceso de proveedor, no borra nada (falla cerrado)', async () => {
    state.userMemberships.u_client = [{ id: 'om_c', organizationId: CLIENT }];
    state.tables.provider_members = { data: null, error: { message: 'sin conexión' } };
    const res = await request(app).delete('/api/admin/users/u_client');
    expect(res.status).not.toBe(200);
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
    expect(queriesOn('users', 'delete')).toHaveLength(0);
  });

  const PURGED_TABLES = ['users', 'company_roster', 'user_invitations', 'support_tickets'];

  it('rechazar el borrado de alguien del equipo o de un proveedor no borra ninguno de sus datos', async () => {
    state.tables.providers = { data: [{ workos_organization_id: 'org_provider' }], error: null };
    state.userMemberships.u_team = [{ id: 'om_t', organizationId: 'org_internal' }];
    state.userMemberships.u_prof = [{ id: 'om_p', organizationId: 'org_provider' }];
    for (const id of ['u_team', 'u_prof']) expect((await request(app).delete(`/api/admin/users/${id}`)).status).toBe(422);
    for (const table of PURGED_TABLES) expect(queriesOn(table, 'delete'), `se borró en ${table}`).toHaveLength(0);
  });

  it('no permite borrarse a sí mismo', async () => {
    const res = await request(app).delete('/api/admin/users/user_admin');
    expect(res.status).toBe(422);
    expect(workosSpies.deleteUser).not.toHaveBeenCalled();
  });

  it('borra a un usuario de una empresa cliente (flujo legítimo)', async () => {
    state.userMemberships.u_client = [{ id: 'om_c', organizationId: CLIENT }];
    state.membershipById.om_c = { id: 'om_c', organizationId: CLIENT, userId: 'u_client' };
    const res = await request(app).delete('/api/admin/users/u_client');
    expect(res.status).toBe(200);
    expect(workosSpies.deleteUser).toHaveBeenCalledWith('u_client');
  });
});
