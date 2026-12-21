import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

// El aprendizaje (inscribirse, practicar, exámenes) es de quien se capacita: Usuario, o Admin con "los administradores también se capacitan".
describe('/api/learning solo para quien se capacita', () => {
  beforeEach(() => { state.tables.learning_enrollments = { data: [], error: null }; });

  it('un Admin cuya empresa no lo capacita recibe 403', async () => {
    authAs.companyAdmin();
    state.identity = { ...state.identity, adminsTrain: false };
    expect((await request(app).get('/api/learning/context')).status).toBe(403);
  });

  it('un Developer recibe 403', async () => {
    authAs.admin();
    expect((await request(app).get('/api/learning/context')).status).toBe(403);
  });

  it.each([
    ['un empleado', () => authAs.employee()],
    ['un Admin cuya empresa lo capacita', () => { authAs.companyAdmin(); state.identity = { ...state.identity, adminsTrain: true }; }],
  ])('%s no es bloqueado por este permiso', async (_who, login) => {
    login();
    expect((await request(app).get('/api/learning/context')).status).not.toBe(403);
  });
});
