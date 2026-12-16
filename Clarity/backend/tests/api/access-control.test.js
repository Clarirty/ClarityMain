import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

describe('health', () => {
  it('responde sin autenticación', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('OK');
  });
});

describe('rutas protegidas sin sesión', () => {
  it.each(['/api/tickets', '/api/courses', '/api/admin/companies', '/api/provider/courses', '/api/users'])(
    'GET %s devuelve 401',
    async (path) => {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
    }
  );
});

describe('rutas protegidas con rol insuficiente', () => {
  it('un empleado no accede al módulo Developer', async () => {
    authAs.employee();
    expect((await request(app).get('/api/courses')).status).toBe(403);
    expect((await request(app).get('/api/admin/companies')).status).toBe(403);
  });

  it('un proveedor no accede a tickets ni a usuarios', async () => {
    authAs.provider();
    expect((await request(app).get('/api/tickets')).status).toBe(403);
    expect((await request(app).get('/api/users')).status).toBe(403);
  });

  it('una cuenta suspendida recibe 403 con su código', async () => {
    authAs.employee();
    state.identity = { ...state.identity, accountStatus: 'suspended' };
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('suspended');
  });
});
