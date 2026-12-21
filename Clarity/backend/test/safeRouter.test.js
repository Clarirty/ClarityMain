import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';

import { errorHandler } from '../middleware/errorHandler.js';
import { safeRouter } from '../utils/asyncRoute.js';

function appWith(register) {
  const router = safeRouter();
  register(router);
  const app = express();
  app.use(router);
  app.use(errorHandler);
  return app;
}

test('un handler async que lanza responde 500 y no tumba el proceso', async () => {
  const app = appWith((r) => r.get('/boom', async () => { throw new Error('fallo de base'); }));
  const res = await request(app).get('/boom');
  assert.equal(res.status, 500);
  assert.equal(res.body.error, 'Error interno del servidor');
});

test('un error con status 4xx conserva su código', async () => {
  const app = appWith((r) => r.post('/x', async () => { throw Object.assign(new Error('mal'), { status: 400 }); }));
  assert.equal((await request(app).post('/x')).status, 400);
});

test('también cubre middlewares async dentro de un arreglo', async () => {
  const app = appWith((r) => r.get('/m', [async () => { throw new Error('mw'); }], (req, res) => res.json({ ok: true })));
  assert.equal((await request(app).get('/m')).status, 500);
});

test('las rutas que responden bien siguen igual', async () => {
  const app = appWith((r) => r.get('/ok', async (req, res) => res.json({ ok: true })));
  const res = await request(app).get('/ok');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
});

test('una URL mal codificada ya no se decodifica dos veces en los parámetros', async () => {
  const app = appWith((r) => r.get('/e/:email', async (req, res) => res.json({ email: req.params.email })));
  const res = await request(app).get('/e/a%2540b.co');
  assert.equal(res.status, 200);
  assert.equal(res.body.email, 'a%40b.co');
});
