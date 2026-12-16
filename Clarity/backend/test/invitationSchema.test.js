import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteUserSchema } from '../validations/invitation.js';

const valid = { cedula: '123', name: 'Ana Pérez', cargo: 'Contador', email: 'ANA@X.co ', organizationId: 'org1' };

test('invitar a alguien limpia el cargo: sin espacios de más ni caracteres invisibles', () => {
  const parsed = inviteUserSchema.safeParse({ ...valid, cargo: '  Auxiliar   de bodega​ ' });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.cargo, 'Auxiliar de bodega');
  assert.equal(parsed.data.email, 'ana@x.co');
});

test('el cargo es obligatorio y admite hasta 120 caracteres, como el catálogo', () => {
  const empty = inviteUserSchema.safeParse({ ...valid, cargo: '   ' });
  assert.equal(empty.success, false);
  assert.equal(empty.error.issues[0].message, 'Ingresa el cargo');

  assert.equal(inviteUserSchema.safeParse({ ...valid, cargo: 'x'.repeat(120) }).success, true);
  const long = inviteUserSchema.safeParse({ ...valid, cargo: 'x'.repeat(121) });
  assert.equal(long.success, false);
  assert.match(long.error.issues[0].message, /120 caracteres/);
});

test('un cargo que no es texto se rechaza', () => {
  assert.equal(inviteUserSchema.safeParse({ ...valid, cargo: 42 }).success, false);
  assert.equal(inviteUserSchema.safeParse({ ...valid, cargo: undefined }).success, false);
});
