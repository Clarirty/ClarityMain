import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRole } from '../services/identityService.js';

test('quien salió del equipo no recupera Developer por la copia de users.role', () => {
  assert.equal(resolveRole({ isTeam: false, lmsUser: { role: 'Developer' } }), null);
  assert.equal(resolveRole({ isTeam: false, workosRole: 'member', lmsUser: { role: 'Developer' } }), 'Usuario');
});

test('los demás roles se resuelven como antes', () => {
  assert.equal(resolveRole({ isTeam: true, lmsUser: { role: 'Usuario' } }), 'Developer');
  assert.equal(resolveRole({ provider: {}, lmsUser: null }), 'Provider');
  assert.equal(resolveRole({ workosRole: 'admin', lmsUser: null }), 'Admin');
  assert.equal(resolveRole({ lmsUser: { role: 'Usuario' } }), 'Usuario');
  assert.equal(resolveRole({ lmsUser: null }), null);
});
