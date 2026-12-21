import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshOnce, isDefinitiveRefreshFailure } from '../middleware/session.js';

const session = { refreshToken: 'rt_1', organizationId: 'org_1' };

test('peticiones simultáneas comparten una sola renovación del refresh token', async () => {
  let calls = 0;
  const client = { userManagement: { authenticateWithRefreshToken: async () => { calls += 1; await new Promise((r) => setTimeout(r, 10)); return { accessToken: 'nuevo' }; } } };
  const results = await Promise.all([refreshOnce(session, client), refreshOnce(session, client), refreshOnce(session, client)]);
  assert.equal(calls, 1);
  assert.deepEqual(results.map((r) => r.accessToken), ['nuevo', 'nuevo', 'nuevo']);
});

test('tras terminar, un refresh token distinto se renueva por separado', async () => {
  let calls = 0;
  const client = { userManagement: { authenticateWithRefreshToken: async () => { calls += 1; return { accessToken: 'x' }; } } };
  await refreshOnce({ refreshToken: 'a' }, client);
  await refreshOnce({ refreshToken: 'b' }, client);
  assert.equal(calls, 2);
});

test('un rechazo definitivo de WorkOS cierra la sesión; un fallo pasajero no', () => {
  assert.equal(isDefinitiveRefreshFailure({ status: 400, code: 'invalid_grant' }), true);
  assert.equal(isDefinitiveRefreshFailure({ status: 401 }), true);
  assert.equal(isDefinitiveRefreshFailure({ status: 500 }), false);
  assert.equal(isDefinitiveRefreshFailure({ status: 429 }), false);
  assert.equal(isDefinitiveRefreshFailure(new Error('fetch failed')), false);
});
