import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

// Cada prueba describe el comportamiento SEGURO esperado. Mientras la
// vulnerabilidad exista se marca con `it.fails`; al corregirla se cambia a `it`.

describe('H-01 login y recuperación de contraseña heredados', () => {
  const retiredEndpoints = [
    ['post', '/api/users/login'],
    ['post', '/api/users/request-otp'],
    ['post', '/api/users/verify-otp'],
    ['post', '/api/users/reset-password-otp'],
    ['post', '/api/users/set-password'],
    ['post', '/api/users/resend-invite'],
    ['get', '/api/users/verify-link'],
  ];

  it.each(retiredEndpoints)('%s %s ya no existe', async (method, path) => {
    const res = await request(app)[method](path).send({ email: 'ana@client.test', password: 'Abcdef123!' });
    expect(res.status).toBe(404);
  });

  it('request-otp no puede entregar un código ni confirmar si un correo existe', async () => {
    state.tables.users = { data: { id: 'u1', full_name: 'Ana', email: 'ana@client.test' }, error: null };
    const res = await request(app).post('/api/users/request-otp').send({ email: 'ana@client.test' });
    expect(res.body).not.toHaveProperty('simulatedOtp');
    expect(res.status).toBe(404);
  });

  it.each([
    ['post', '/api/users'],
    ['post', '/api/users/companies'],
    ['put', '/api/users/u1'],
    ['delete', '/api/users/u1'],
    ['patch', '/api/users/u1/status'],
  ])('el CRUD heredado %s %s ya no existe aunque sea admin', async (method, path) => {
    authAs.admin();
    const res = await request(app)[method](path).send({});
    expect(res.status).toBe(404);
  });
});

describe('H-01 sesión heredada por contraseña', () => {
  it('una cookie con kind=password ya no da acceso de admin', async () => {
    state.auth = { kind: 'password', userId: null, lmsUserId: 'u1', user: { email: 'dev@clarity.test' } };
    state.identity = { role: 'Developer', accountStatus: 'active' };
    const res = await request(app).get('/api/courses');
    expect(res.status).toBe(403);
  });
});
