import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

// Las rutas que aceptan imágenes en base64 leen cuerpos de hasta 10 MB. Eso solo se hace para quien ya tiene sesión:
// si no, cualquiera podría gastar memoria y CPU del servidor con un cuerpo enorme sin siquiera haber entrado.
const huge = JSON.stringify({ title: 'x', description: 'y', attachment_url: `data:image/png;base64,${'A'.repeat(11_000_000)}` });
const send = (path) => request(app).post(path).set('Content-Type', 'application/json').send(huge);
// Sin sesión el servidor responde 401 sin leer el cuerpo y corta la conexión: el cliente puede ver ese 401 o la conexión reiniciada.
const outcome = (path) => send(path).then((res) => res.status, (error) => error.code);

describe('la sesión se comprueba antes de leer cuerpos grandes', () => {
  it.each(['/api/tickets', '/api/courses', '/api/provider/courses'])('%s sin sesión no lee 11 MB: responde 401 o corta la conexión, nunca 413', async (path) => {
    state.auth = null;
    const result = await outcome(path);
    expect([401, 'ECONNRESET', 'EPIPE']).toContain(result);
  });

  it('con sesión, el mismo cuerpo se lee y se rechaza por exceder el límite (413)', async () => {
    authAs.employee();
    expect((await send('/api/tickets')).status).toBe(413);
  });

  it('con sesión, un cuerpo normal sigue pasando y la validación de la ruta responde', async () => {
    authAs.employee();
    const res = await request(app).post('/api/tickets').send({ title: 'Hola', description: 'Algo no funciona' });
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(413);
  });
});

describe('las rutas de taxonomía y laboratorio (límite de 2 MB) también piden sesión antes de leer el cuerpo', () => {
  const big = JSON.stringify({ items: 'A'.repeat(3_000_000) });
  const sendBig = (path) => request(app).post(path).set('Content-Type', 'application/json').send(big);
  const outcomeBig = (path) => sendBig(path).then((res) => res.status, (error) => error.code);

  it.each(['/api/taxonomy/bulk-delete', '/api/provider/taxonomy', '/api/laboratory/approve-skills'])('%s sin sesión responde 401 o corta la conexión, nunca 413', async (path) => {
    state.auth = null;
    expect([401, 'ECONNRESET', 'EPIPE']).toContain(await outcomeBig(path));
  });

  it('con sesión, el cuerpo de 3 MB se lee y se rechaza por exceder 2 MB (413)', async () => {
    authAs.admin();
    expect((await sendBig('/api/taxonomy/bulk-delete')).status).toBe(413);
  });
});
