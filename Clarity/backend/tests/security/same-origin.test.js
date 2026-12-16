import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { getAuthEnv } from '../../config/env.js';

const appOrigin = new URL(getAuthEnv().APP_URL).origin;

describe('escrituras solo desde el origen de la app (CSRF)', () => {
  it('una escritura desde otro sitio se rechaza antes de llegar a la ruta', async () => {
    const res = await request(app).post('/api/tickets').set('Origin', 'https://sitio-malo.example').send({ title: 'x' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/origen/i);
  });

  it('una escritura desde la propia app sigue su camino (aquí falla por falta de sesión, no por el origen)', async () => {
    const res = await request(app).post('/api/tickets').set('Origin', appOrigin).send({ title: 'y' });
    expect(res.status).toBe(401);
  });

  it('sin cabecera Origin (herramientas o pruebas) no se bloquea, y leer desde otro origen no se bloquea aquí', async () => {
    expect((await request(app).post('/api/tickets').send({ title: 'z' })).status).toBe(401);
    expect((await request(app).get('/api/tickets').set('Origin', 'https://sitio-malo.example')).status).toBe(401);
  });

  it('una escritura que el navegador marca como de otro sitio se rechaza aunque no traiga Origin', async () => {
    const res = await request(app).post('/api/tickets').set('Sec-Fetch-Site', 'cross-site').send({ title: 'x' });
    expect(res.status).toBe(403);
  });

  it.each(['same-origin', 'same-site', 'none'])('Sec-Fetch-Site: %s sigue su camino', async (site) => {
    const res = await request(app).post('/api/tickets').set('Sec-Fetch-Site', site).send({ title: 'x' });
    expect(res.status).toBe(401);
  });
});
