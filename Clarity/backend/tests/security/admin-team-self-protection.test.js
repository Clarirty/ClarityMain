import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state, workosSpies } from '../helpers/fakes.js';

// Quien llama es `user_admin` (authAs.admin). El usuario afectado sale de la membresía, no del cuerpo.
const ME = 'user_admin';

beforeEach(() => {
  authAs.admin();
  state.orgMembers = { org_internal: [{ id: 'om_me' }, { id: 'om_other' }] };
  state.membershipById = {
    om_me: { id: 'om_me', organizationId: 'org_internal', userId: ME, status: 'active' },
    om_other: { id: 'om_other', organizationId: 'org_internal', userId: 'u_other', status: 'active' },
    om_client: { id: 'om_client', organizationId: 'org_client', userId: 'u_client', status: 'active' },
  };
  state.adminMemberships = [{ id: 'om_me', role: { slug: 'admin' } }, { id: 'om_other', role: { slug: 'admin' } }];
});

describe('el equipo interno no puede quitarse el acceso a sí mismo mintiendo en el cuerpo', () => {
  it.each([
    ['patch', '/api/admin/admins/om_me/deactivate', () => workosSpies.deactivateMembership],
    ['delete', '/api/admin/admins/om_me', () => workosSpies.deleteMembership],
  ])('%s sobre mi propia membresía se rechaza aunque targetUserId sea de otra persona', async (method, url, spy) => {
    const res = await request(app)[method](url).send({ targetUserId: 'u_other' });
    expect(res.status).toBe(422);
    expect(spy()).not.toHaveBeenCalled();
  });

  it('no hace falta mandar targetUserId: la persona afectada sale de la membresía', async () => {
    const res = await request(app).patch('/api/admin/admins/om_me/deactivate').send({});
    expect(res.status).toBe(422);
    expect(workosSpies.deactivateMembership).not.toHaveBeenCalled();
  });

  it('una membresía de otra organización no se toca desde este módulo', async () => {
    const res = await request(app).patch('/api/admin/admins/om_client/deactivate').send({ targetUserId: 'u_client' });
    expect(res.status).toBe(404);
    expect(workosSpies.deactivateMembership).not.toHaveBeenCalled();
  });

  it('el flujo legítimo sigue funcionando: suspender y borrar a otra persona del equipo', async () => {
    expect((await request(app).patch('/api/admin/admins/om_other/deactivate').send({ targetUserId: 'u_other' })).status).toBe(200);
    expect(workosSpies.deactivateMembership).toHaveBeenCalledWith('om_other');
    expect((await request(app).delete('/api/admin/admins/om_other').send({ targetUserId: 'u_other' })).status).toBe(200);
    expect(workosSpies.deleteMembership).toHaveBeenCalledWith('om_other');
  });
});
