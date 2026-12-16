import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSlidingLimit } from '../utils/slidingWindowLimit.js';

test('deja pasar hasta el tope dentro de la ventana y luego rechaza', () => {
  let time = 0;
  const limit = createSlidingLimit(3, 1000, () => time);
  assert.deepEqual([1, 2, 3, 4].map(() => limit.allow('a')), [true, true, true, false]);
  assert.equal(limit.allow('b'), true);
});

test('vuelve a dejar pasar cuando la ventana se vence', () => {
  let time = 0;
  const limit = createSlidingLimit(1, 1000, () => time);
  assert.equal(limit.allow('a'), true);
  time = 999;
  assert.equal(limit.allow('a'), false);
  time = 1000;
  assert.equal(limit.allow('a'), true);
});

test('las claves que ya no tienen intentos en la ventana se barren: la memoria no crece con cada correo distinto', () => {
  let time = 0;
  const limit = createSlidingLimit(5, 1000, () => time);
  for (let i = 0; i < 500; i += 1) limit.allow(`persona${i}@x.com`);
  assert.equal(limit.size(), 500);
  time = 5000;
  limit.allow('nueva@x.com');
  assert.equal(limit.size(), 1);
});
