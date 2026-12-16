import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

// Rutas de aprendizaje, diagnóstico y gestión de cursos (integradas desde la rama de Ana):
// ninguna debe responder sin una sesión válida ni a quien no le corresponde.
const READ_ROUTES = [
  '/api/learning/context',
  '/api/learning/catalog',
  '/api/learning-insights/employee',
  '/api/company-profile',
  '/api/diagnostic/pending',
  '/api/courses',
  '/api/courses/context',
];

describe('rutas nuevas: exigen sesión', () => {
  it.each(READ_ROUTES)('%s responde 401 sin sesión', async (path) => {
    state.auth = null;
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
  });

  it.each([
    ['post', '/api/learning/enrollments'],
    ['put', '/api/learning/context'],
    ['post', '/api/diagnostic/00000000-0000-4000-8000-000000000001/submit'],
    ['post', '/api/courses'],
  ])('%s %s responde 401 sin sesión', async (method, path) => {
    state.auth = null;
    const res = await request(app)[method](path).send({ x: 1 });
    expect(res.status).toBe(401);
  });
});

describe('rutas nuevas: separan por rol', () => {
  it('la gestión de cursos no es para un empleado', async () => {
    authAs.employee();
    expect((await request(app).get('/api/courses')).status).toBe(403);
    expect((await request(app).post('/api/courses').send({ title: 'x' })).status).toBe(403);
  });

  it('un proveedor externo no entra al aprendizaje ni a la gestión por empresa', async () => {
    authAs.provider();
    state.identity = { role: 'Provider', accountStatus: 'active' };
    for (const path of ['/api/learning/context', '/api/courses', '/api/company-profile', '/api/diagnostic/pending']) {
      expect((await request(app).get(path)).status).toBe(403);
    }
  });

  it('el laboratorio y los correos del sistema siguen siendo solo del equipo de Clarity', async () => {
    authAs.employee();
    expect((await request(app).get('/api/laboratory/exams')).status).toBe(403);
    expect((await request(app).get('/api/templates')).status).toBe(403);
    authAs.companyAdmin();
    expect((await request(app).get('/api/laboratory/exams')).status).toBe(403);
    expect((await request(app).post('/api/templates/test').send({ email: 'a@client.test', templateId: 'invitation' })).status).toBe(403);
  });

  it('una sesión heredada (kind=password) no entra a la gestión de cursos', async () => {
    state.auth = { kind: 'password', userId: null, lmsUserId: 'u1', user: { email: 'dev@clarity.test' } };
    state.identity = { id: 'u1', role: 'Developer', accountStatus: 'active', isClarityTeam: true };
    expect((await request(app).get('/api/courses')).status).toBe(403);
  });
});
