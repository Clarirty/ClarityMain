import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

const build = (register) => {
  const app = express();
  const handle = routeHandler((res, error) => sendStatusError(res, error, { label: 'prueba', fallback: 'Falló algo interno.' }));
  register(app, handle);
  return app;
};

describe('routeHandler', () => {
  it('responde con el valor que devuelve la acción, 200 por defecto o el código pedido', async () => {
    const app = build((app, handle) => {
      app.get('/ok', handle(async () => ({ hola: 'mundo' })));
      app.post('/creado', handle(async () => ({ id: 1 }), 201));
    });
    expect((await request(app).get('/ok')).body).toEqual({ hola: 'mundo' });
    const created = await request(app).post('/creado');
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: 1 });
  });

  it('conserva el código que la propia acción fijó con res.status', async () => {
    const app = build((app, handle) => app.post('/x', handle(async (req, res) => { res.status(202); return { aceptado: true }; })));
    expect((await request(app).post('/x')).status).toBe(202);
  });

  it('si la acción responde por su cuenta no vuelve a enviar nada', async () => {
    const app = build((app, handle) => app.get('/propio', handle(async (req, res) => res.status(200).json({ propio: true }))));
    const res = await request(app).get('/propio');
    expect(res.body).toEqual({ propio: true });
  });

  it('una acción sin resultado termina vacía y no deja la petición colgada', async () => {
    const app = build((app, handle) => app.delete('/nada', handle(async () => {}, 204)));
    const res = await request(app).delete('/nada');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('un error con status se muestra tal cual, con su code', async () => {
    const app = build((app, handle) => app.get('/malo', handle(async () => { throw Object.assign(new Error('Ese curso no existe.'), { status: 404, code: 'NOT_FOUND' }); })));
    const res = await request(app).get('/malo');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Ese curso no existe.', code: 'NOT_FOUND' });
  });

  it('un error interno no filtra su mensaje y se registra', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = build((app, handle) => app.get('/roto', handle(() => { throw new Error('contraseña de la base: secreto'); })));
    const res = await request(app).get('/roto');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Falló algo interno.');
    expect(JSON.stringify(res.body)).not.toContain('secreto');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('si falla después de haber respondido no se cae ni responde dos veces', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = build((app, handle) => app.get('/tarde', handle(async (req, res) => { res.json({ ya: true }); throw new Error('tarde'); })));
    const res = await request(app).get('/tarde');
    expect(res.body).toEqual({ ya: true });
    log.mockRestore();
  });
});
