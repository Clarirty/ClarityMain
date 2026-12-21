import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteAdminSchema, inviteUserSchema } from '../validations/invitation.js';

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

test('cédula, nombre y correo tienen los mismos topes que la base (40, 200 y 320)', () => {
  assert.equal(inviteUserSchema.safeParse({ ...valid, cedula: '1'.repeat(40) }).success, true);
  assert.match(inviteUserSchema.safeParse({ ...valid, cedula: '1'.repeat(41) }).error.issues[0].message, /40 caracteres/);
  assert.equal(inviteUserSchema.safeParse({ ...valid, name: 'a'.repeat(200) }).success, true);
  assert.match(inviteUserSchema.safeParse({ ...valid, name: 'a'.repeat(201) }).error.issues[0].message, /200 caracteres/);
  assert.equal(inviteUserSchema.safeParse({ ...valid, email: `${'a'.repeat(330)}@x.co` }).success, false);
  assert.equal(inviteAdminSchema.safeParse({ name: 'a'.repeat(201), email: 'a@x.co' }).success, false);
  assert.equal(inviteAdminSchema.safeParse({ name: 'Ana', email: 'a@x.co' }).success, true);
});
