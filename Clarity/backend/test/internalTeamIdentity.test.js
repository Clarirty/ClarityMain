import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureLmsUser, findLmsUser } from '../services/identityService.js';

const auth = { userId: 'user_workos', user: { email: 'team@example.test', firstName: 'Equipo', lastName: 'Clarity' } };

test('un integrante verificado obtiene un ID LMS para ser autor de cursos', async () => {
  let inserted;
  const db = { from: table => {
    assert.equal(table, 'users');
    return { insert: payload => {
      inserted = payload;
      return { select: () => ({ single: async () => ({ data: { id: 'lms-user', ...payload }, error: null }) }) };
    } };
  } };
  const result = await ensureLmsUser(auth, 'Developer', db);
  assert.equal(result.id, 'lms-user');
  assert.equal(inserted.workos_user_id, auth.userId);
  assert.equal(inserted.role, 'Developer');
  assert.equal(inserted.onboarding_completed, true);
});

test('un primer acceso simultáneo reutiliza la fila creada por la otra petición', async () => {
  const existing = { id: 'lms-user', role: 'Developer' };
  const db = { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '23505' } }) }) }) }) };
  assert.equal(await ensureLmsUser(auth, 'Developer', db, async candidate => {
    assert.equal(candidate.userId, auth.userId);
    return existing;
  }), existing);
});

test('no crea una identidad incompleta sin ID de WorkOS y correo verificado', async () => {
  const db = { from: () => { throw new Error('No debe escribir'); } };
  assert.equal(await ensureLmsUser({ userId: null, user: auth.user }, 'Developer', db), null);
  assert.equal(await ensureLmsUser({ userId: auth.userId, user: {} }, 'Developer', db), null);
});

test('un correo heredado vinculado a otro WorkOS no concede su identidad LMS', async () => {
  const db = { from: table => {
    assert.equal(table, 'users');
    return { select: columns => {
      assert.match(columns, /workos_user_id/);
      return {
        eq: () => ({ maybeSingle: async () => ({ data: null }) }),
        ilike: () => ({ maybeSingle: async () => ({ data: { id: 'otra-persona', workos_user_id: 'otro-workos' } }) }),
      };
    } };
  } };
  assert.equal(await findLmsUser(auth, db), null);
});
