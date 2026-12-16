import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createLearningService } from '../services/learningService.js';

const company = randomUUID(), user = randomUUID(), covered = randomUUID(), missing = randomUUID();
const actor = { id: user, company_id: company };
const input = skillIds => ({ expected_user_id: user, expected_company_id: company, expected_version: 0, goal_summary: 'Quiero liderar proyectos de análisis de datos', project_context: '', desired_outcome: '', interested_skill_ids: skillIds });

function fakeDb({ saveError = null, needsError = false } = {}) {
  const registered = [];
  const db = {
    registered,
    rpc: async (name, args) => {
      if (name === 'save_learning_goal') return saveError ? { data: null, error: saveError } : { data: { user_id: user, company_id: company, version: 1, interested_skill_ids: args.p_goal.interested_skill_ids }, error: null };
      if (name === 'register_learning_content_need') { registered.push(args); return { data: {}, error: needsError ? new Error('necesidades caídas') : null }; }
      throw new Error(`rpc inesperado: ${name}`);
    },
    from(table) {
      if (table === 'course_catalog') {
        const query = { select: () => query, eq: () => query, or: () => query, then: resolve => resolve({ data: [{ id: 'k1', skill_ids: [covered] }], error: null }) };
        return query;
      }
      if (table === 'course_company_access') {
        const query = { select: () => query, eq: () => query, then: resolve => resolve({ data: [], error: null }) };
        return query;
      }
      if (table === 'learning_content_needs') {
        return {
          select: () => { const query = { eq: () => query, limit: () => query, then: resolve => resolve({ data: [], error: null }) }; return query; },
          update: () => { const query = { eq: () => query, not: () => query, then: resolve => resolve({ error: null }) }; return query; },
        };
      }
      if (table === 'skills') {
        return { select: () => ({ in: async (_column, ids) => ({ data: ids.map(id => ({ id, name: id === missing ? 'Negociación' : 'Otra' })), error: null }) }) };
      }
      throw new Error(`tabla inesperada: ${table}`);
    },
  };
  return db;
}

test('al guardar objetivos devuelve el contexto y las competencias que aún no tienen curso', async () => {
  const db = fakeDb();
  const saved = await createLearningService(db, { notify: async () => {} }).saveContext(actor, input([covered, missing]));
  assert.equal(saved.version, 1);
  assert.deepEqual(saved.content_gaps, [{ skill_id: missing, skill: 'Negociación' }]);
  assert.deepEqual(db.registered.map(need => [need.p_skill_id, need.p_source, need.p_due_at]), [[missing, 'assistant', null]]);
});

test('si todas las competencias ya tienen curso no hay brechas', async () => {
  const saved = await createLearningService(fakeDb(), { notify: async () => {} }).saveContext(actor, input([covered]));
  assert.deepEqual(saved.content_gaps, []);
});

test('si falla el registro de necesidades los objetivos igual se guardan', async t => {
  t.mock.method(console, 'error', () => {});
  const saved = await createLearningService(fakeDb({ needsError: true }), { notify: async () => {} }).saveContext(actor, input([missing]));
  assert.equal(saved.version, 1);
  assert.deepEqual(saved.content_gaps, []);
});

test('si falla el guardado de los objetivos no se registra ninguna necesidad', async () => {
  const db = fakeDb({ saveError: new Error('conflicto de versión') });
  await assert.rejects(createLearningService(db, { notify: async () => {} }).saveContext(actor, input([missing])), /conflicto de versión/);
  assert.equal(db.registered.length, 0);
});
