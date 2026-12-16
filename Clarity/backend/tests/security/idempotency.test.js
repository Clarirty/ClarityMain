import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIdempotency } from '../../middleware/idempotency.js';

let calls;
let clock;
let release;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(createIdempotency({ now: () => clock }));
  app.post('/items', async (req, res) => {
    calls += 1;
    const id = calls;
    if (release) await release.promise;
    res.status(201).json({ id, name: req.body.name });
  });
  app.post('/boom', (req, res) => {
    calls += 1;
    res.status(500).json({ error: 'fallo' });
  });
  app.get('/items', (req, res) => {
    calls += 1;
    res.json({ calls });
  });
  return app;
}

const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

beforeEach(() => {
  calls = 0;
  clock = 1_000_000;
  release = null;
});

describe('idempotencia de escrituras', () => {
  it('dos POST idénticos a la vez ejecutan una sola vez y los dos reciben la misma respuesta', async () => {
    const app = buildApp();
    release = deferred();
    const first = request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' }).then((r) => r);
    const second = request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' }).then((r) => r);
    await new Promise((resolve) => setTimeout(resolve, 50));
    release.resolve();
    const [a, b] = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(b.body).toEqual(a.body);
    expect([a, b].filter((r) => r.headers['idempotent-replayed'] === 'true')).toHaveLength(1);
  });

  it('un POST idéntico justo después (menos de 2 s) recibe la respuesta guardada', async () => {
    const app = buildApp();
    const a = await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' });
    clock += 1_000;
    const b = await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' });
    expect(calls).toBe(1);
    expect(b.body).toEqual(a.body);
  });

  it('pasados 2 s la misma acción se ejecuta de nuevo (es una acción nueva)', async () => {
    const app = buildApp();
    await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' });
    clock += 2_500;
    await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' });
    expect(calls).toBe(2);
  });

  it('cuerpos distintos, sesiones distintas o rutas distintas no se confunden', async () => {
    const app = buildApp();
    await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'x' });
    await request(app).post('/items').set('Cookie', 'sid=a').send({ name: 'y' });
    await request(app).post('/items').set('Cookie', 'sid=b').send({ name: 'x' });
    expect(calls).toBe(3);
  });

  it('con Idempotency-Key la repetición se reconoce aunque pasen minutos, pero no con otra clave', async () => {
    const app = buildApp();
    const send = (key) => request(app).post('/items').set('Cookie', 'sid=a').set('Idempotency-Key', key).send({ name: 'x' });
    const a = await send('k1');
    clock += 5 * 60 * 1000;
    const b = await send('k1');
    expect(calls).toBe(1);
    expect(b.body).toEqual(a.body);
    await send('k2');
    expect(calls).toBe(2);
    clock += 11 * 60 * 1000;
    await send('k1');
    expect(calls).toBe(3);
  });

  it('un error del servidor no se guarda: el reintento se ejecuta', async () => {
    const app = buildApp();
    await request(app).post('/boom').set('Cookie', 'sid=a').send({ a: 1 });
    await request(app).post('/boom').set('Cookie', 'sid=a').send({ a: 1 });
    expect(calls).toBe(2);
  });

  it('las lecturas (GET) no se tocan', async () => {
    const app = buildApp();
    await request(app).get('/items');
    await request(app).get('/items');
    expect(calls).toBe(2);
  });
});
