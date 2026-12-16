import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { authAs, queriesOn, state } from '../helpers/fakes.js';

const auditRows = () => queriesOn('request_log', 'insert').map((q) => q.ops.find(([op]) => op === 'insert')[1][0]);
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  authAs.admin();
});

describe('registro de auditoría', () => {
  it('una escritura de un administrador deja una fila con quién, ruta y resultado', async () => {
    const res = await request(app).post('/api/taxonomy').send({ caso: 1 });
    await flush();
    const rows = auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: 'u_dev',
      method: 'POST',
      path: '/api/taxonomy',
      status: res.status,
    });
  });

  it('no guarda el cuerpo ni la consulta de la petición', async () => {
    await request(app).post('/api/taxonomy?token=secreto').send({ password: 'x', skill: 'y' });
    await flush();
    const row = auditRows()[0];
    expect(JSON.stringify(row)).not.toMatch(/secreto|password/);
    expect(row.path).toBe('/api/taxonomy');
  });

  it('también registra los intentos rechazados (sin sesión)', async () => {
    state.auth = null;
    const res = await request(app).post('/api/taxonomy').send({ caso: 2 });
    await flush();
    expect(res.status).toBe(401);
    expect(auditRows()[0]).toMatchObject({ status: 401, user_id: null, company_id: null });
  });

  it('las lecturas no se registran', async () => {
    await request(app).get('/api/taxonomy');
    await flush();
    expect(auditRows()).toHaveLength(0);
  });

  it('si el registro falla, la petición responde igual', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.tables.request_log = { data: null, error: { message: 'relation does not exist' } };
    const res = await request(app).post('/api/taxonomy').send({ caso: 3 });
    await flush();
    expect(res.status).toBeLessThan(500);
    expect(console.error).toHaveBeenCalled();
  });
});
