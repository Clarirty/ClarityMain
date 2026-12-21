import test from 'node:test';
import assert from 'node:assert/strict';
import { isClarityTeamMember, invalidateClarityTeamMembership } from '../services/identityService.js';
import { getWorkosClient } from '../config/workos.js';

// El cliente de WorkOS real se sustituye en sus métodos: así se cuentan las llamadas sin red.
const users = getWorkosClient().userManagement;
const original = users.listOrganizationMemberships;
const restore = () => { users.listOrganizationMemberships = original; invalidateClarityTeamMembership(); };

test('varias consultas seguidas de la misma persona llaman una sola vez a WorkOS (ADV-09)', async () => {
  invalidateClarityTeamMembership();
  let calls = 0;
  users.listOrganizationMemberships = async () => { calls += 1; return { data: [{ id: 'm1' }] }; };
  try {
    assert.equal(await isClarityTeamMember('user_a'), true);
    assert.equal(await isClarityTeamMember('user_a'), true);
    assert.equal(await isClarityTeamMember('user_a'), true);
    assert.equal(calls, 1);
    assert.equal(await isClarityTeamMember('user_b'), true);
    assert.equal(calls, 2);
  } finally { restore(); }
});

test('un fallo de WorkOS no se cachea: la siguiente consulta vuelve a preguntar', async () => {
  invalidateClarityTeamMembership();
  let calls = 0;
  users.listOrganizationMemberships = async () => { calls += 1; if (calls === 1) throw new Error('429'); return { data: [{ id: 'm1' }] }; };
  const silent = console.error; console.error = () => {};
  try {
    assert.equal(await isClarityTeamMember('user_c'), false);
    assert.equal(await isClarityTeamMember('user_c'), true);
    assert.equal(calls, 2);
  } finally { console.error = silent; restore(); }
});

test('invalidar la caché hace que un cambio de membresía se vea de inmediato', async () => {
  invalidateClarityTeamMembership();
  let member = true;
  users.listOrganizationMemberships = async () => ({ data: member ? [{ id: 'm1' }] : [] });
  try {
    assert.equal(await isClarityTeamMember('user_d'), true);
    member = false;
    invalidateClarityTeamMembership('user_d');
    assert.equal(await isClarityTeamMember('user_d'), false);
  } finally { restore(); }
});
