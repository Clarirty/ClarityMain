import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcileDiagnosticLearningNeeds, syncAssistantContentNeeds } from '../services/learningAssignmentService.js';
import { groupContentNeeds } from '../services/contentNeeds.js';

const actor = { id: 'u1', company_id: 'c1' };

/** Cliente falso: registra rpc, update y los select de necesidades abiertas; responde cursos y necesidades configurables. */
function fakeDb({ courses = [], openNeedSkills = [], failRpc = null, fulfilledByCourse = {}, access = [] } = {}) {
  const calls = { rpc: [], updates: [] };
  return {
    calls,
    rpc: async (name, args) => {
      calls.rpc.push({ name, args });
      if (failRpc === name) return { data: null, error: new Error(`${name} falló`) };
      return { data: name === 'fulfill_learning_content_needs' ? (fulfilledByCourse[args.p_course_id] ?? 0) : {}, error: null };
    },
    from(table) {
      if (table === 'course_catalog') {
        const query = { select: () => query, eq: () => query, or: () => query, then: resolve => resolve({ data: courses, error: null }) };
        return query;
      }
      if (table === 'course_company_access') {
        const query = { select: () => query, eq: () => query, then: resolve => resolve({ data: access, error: null }) };
        return query;
      }
      if (table === 'learning_content_needs') {
        return {
          select: () => {
            // Responde solo las necesidades abiertas de la competencia por la que se pregunta.
            let skill = null;
            const query = {
              eq: (column, value) => { if (column === 'skill_id') skill = value; return query; },
              limit: () => query,
              then: resolve => resolve({ data: openNeedSkills.filter(id => id === skill).map(skill_id => ({ skill_id })), error: null }),
            };
            return query;
          },
          update: patch => {
            const operation = { patch, filters: [] };
            calls.updates.push(operation);
            const query = {
              eq: (column, value) => { operation.filters.push(['eq', column, value]); return query; },
              not: (column, operator, value) => { operation.filters.push(['not', column, operator, value]); return query; },
              then: resolve => resolve({ error: null }),
            };
            return query;
          },
        };
      }
      throw new Error(`tabla inesperada: ${table}`);
    },
  };
}

const registered = db => db.calls.rpc.filter(call => call.name === 'register_learning_content_need').map(call => call.args);

test('un resultado diagnóstico por debajo de 50 % registra la necesidad, sin plazo propio (lo pone el curso que la cubra)', async () => {
  const db = fakeDb();
  const result = await reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 1, total: 3 }, { skill_id: 's2', correct: 3, total: 3 }, { skill_id: 's3', correct: 1, total: 2 }], db, { notify: async () => {} });
  const needs = registered(db);
  assert.deepEqual(needs.map(need => need.p_skill_id).sort(), ['s1']);
  assert.equal(needs[0].p_source, 'diagnostic');
  assert.equal(needs[0].p_company_id, 'c1');
  assert.equal(needs[0].p_user_id, 'u1');
  assert.equal(needs[0].p_due_at, null);
  assert.equal(result.registered, 1);
});

test('sin brechas no registra nada ni consulta cursos', async () => {
  const db = fakeDb();
  assert.deepEqual(await reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 3, total: 3 }], db, { notify: async () => {} }), { registered: 0, fulfilled: 0 });
  assert.equal(db.calls.rpc.length, 0);
});

test('si ya hay un curso publicado que cubre la brecha, intenta resolverla de inmediato', async () => {
  const db = fakeDb({ courses: [{ id: 'k1', skill_ids: ['s1'] }, { id: 'k2', skill_ids: ['otra'] }], fulfilledByCourse: { k1: 1 } });
  const result = await reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 0, total: 3 }], db, { notify: async () => {} });
  assert.deepEqual(db.calls.rpc.filter(call => call.name === 'fulfill_learning_content_needs').map(call => call.args.p_course_id), ['k1']);
  assert.equal(result.fulfilled, 1);
});

test('un error al registrar la necesidad se propaga', async () => {
  await assert.rejects(reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 0, total: 3 }], fakeDb({ failRpc: 'register_learning_content_need' }), { notify: async () => {} }), /register_learning_content_need falló/);
});

test('avisa a Developer solo cuando es la primera necesidad abierta de esa competencia', async () => {
  const notified = [];
  const notify = async need => notified.push(need);
  await reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 0, total: 3 }, { skill_id: 's2', correct: 0, total: 3 }], fakeDb({ openNeedSkills: ['s2'] }), { notify });
  assert.deepEqual(notified.map(need => need.skill_id), ['s1']);
  assert.equal(notified[0].source, 'diagnostic');
  assert.equal(notified[0].company_id, 'c1');
  assert.equal(notified[0].due_at, null);
});

test('si el aviso falla no se pierde la necesidad ni se rompe el flujo', async t => {
  t.mock.method(console, 'error', () => {});
  const db = fakeDb();
  const result = await reconcileDiagnosticLearningNeeds(actor, [{ skill_id: 's1', correct: 0, total: 3 }], db, { notify: async () => { throw new Error('correo caído'); } });
  assert.equal(result.registered, 1);
  assert.equal(registered(db).length, 1);
});

test('al guardar objetivos, una competencia sin curso disponible queda registrada como necesidad del asistente sin vencimiento', async () => {
  const db = fakeDb({ courses: [{ id: 'k1', skill_ids: ['s1'] }] });
  const result = await syncAssistantContentNeeds(actor, ['s1', 's2'], 'Quiero dominar la negociación comercial', db, { notify: async () => {} });
  const needs = registered(db);
  assert.deepEqual(needs.map(need => need.p_skill_id), ['s2']);
  assert.equal(needs[0].p_source, 'assistant');
  assert.equal(needs[0].p_due_at, null);
  assert.match(needs[0].p_reason, /negociación comercial/);
  assert.deepEqual(result.gaps, ['s2']);
});

test('si todas las competencias ya tienen curso no registra nada', async () => {
  const db = fakeDb({ courses: [{ id: 'k1', skill_ids: ['s1', 's2'] }] });
  const result = await syncAssistantContentNeeds(actor, ['s1', 's2'], 'Objetivo suficientemente largo', db, { notify: async () => {} });
  assert.equal(registered(db).length, 0);
  assert.deepEqual(result.gaps, []);
});

test('un curso que la empresa dejó como no listado (o uno propio no listado) no cuenta como curso disponible', async () => {
  const db = fakeDb({
    courses: [
      { id: 'k1', owner_company_id: null, skill_ids: ['s1'] },
      { id: 'k2', owner_company_id: 'c1', unlisted: true, skill_ids: ['s2'] },
      { id: 'k3', owner_company_id: null, skill_ids: ['s3'] },
    ],
    access: [{ course_id: 'k1', mode: 'unlisted' }, { course_id: 'k3', mode: 'mandatory' }],
  });
  const result = await syncAssistantContentNeeds(actor, ['s1', 's2', 's3'], 'Objetivo suficientemente largo', db, { notify: async () => {} });
  assert.deepEqual(result.gaps, ['s1', 's2']);
});

test('las necesidades del asistente de competencias que la persona quitó de sus intereses se cancelan', async () => {
  const db = fakeDb({ courses: [] });
  await syncAssistantContentNeeds(actor, ['s2'], 'Objetivo suficientemente largo', db, { notify: async () => {} });
  const [update] = db.calls.updates;
  assert.equal(update.patch.status, 'cancelled');
  assert.deepEqual(update.filters.filter(filter => filter[0] === 'eq'), [['eq', 'company_id', 'c1'], ['eq', 'user_id', 'u1'], ['eq', 'source', 'assistant'], ['eq', 'status', 'open']]);
  assert.deepEqual(update.filters.find(filter => filter[0] === 'not'), ['not', 'skill_id', 'in', '(s2)']);
});

test('sin intereses se cancelan todas las necesidades abiertas del asistente de esa persona', async () => {
  const db = fakeDb();
  await syncAssistantContentNeeds(actor, [], 'Objetivo suficientemente largo', db, { notify: async () => {} });
  const [update] = db.calls.updates;
  assert.equal(update.filters.some(filter => filter[0] === 'not'), false);
  assert.equal(registered(db).length, 0);
});

test('agrupa las necesidades abiertas por competencia con personas, empresas y el primer vencimiento', () => {
  const rows = [
    { id: 'n1', skill_id: 's1', skills: { name: 'Excel Básico' }, company_id: 'c1', companies: { name: 'Acme' }, user_id: 'u1', users: { full_name: 'Ana' }, source: 'diagnostic', due_at: '2030-02-10T00:00:00Z', created_at: '2030-01-05T00:00:00Z' },
    { id: 'n2', skill_id: 's1', skills: { name: 'Excel Básico' }, company_id: 'c2', companies: { name: 'Beta' }, user_id: 'u2', users: { full_name: 'Luis' }, source: 'assistant', due_at: null, created_at: '2030-01-03T00:00:00Z' },
    { id: 'n3', skill_id: 's1', skills: { name: 'Excel Básico' }, company_id: 'c1', companies: { name: 'Acme' }, user_id: 'u3', users: { full_name: 'Eva' }, source: 'diagnostic', due_at: '2030-01-20T00:00:00Z', created_at: '2030-01-06T00:00:00Z' },
    { id: 'n4', skill_id: 's2', skills: { name: 'Negociación' }, company_id: 'c1', companies: { name: 'Acme' }, user_id: null, users: null, source: 'company', due_at: '2030-01-10T00:00:00Z', created_at: '2030-01-07T00:00:00Z' },
  ];
  const groups = groupContentNeeds(rows);
  assert.equal(groups.length, 2);
  // Primero la que vence antes.
  assert.deepEqual(groups.map(group => group.skill_name), ['Negociación', 'Excel Básico']);
  const excel = groups.find(group => group.skill_id === 's1');
  assert.equal(excel.people, 3);
  assert.deepEqual(excel.companies, ['Acme', 'Beta']);
  // Los ids van en el mismo orden que los nombres, para precargar la audiencia de un curso nuevo.
  assert.deepEqual(excel.company_ids, ['c1', 'c2']);
  assert.deepEqual(excel.sources.sort(), ['assistant', 'diagnostic']);
  assert.equal(excel.next_due_at, '2030-01-20T00:00:00Z');
  assert.equal(excel.requested_at, '2030-01-03T00:00:00Z');
  const negotiation = groups.find(group => group.skill_id === 's2');
  assert.equal(negotiation.people, 0);
  assert.deepEqual(negotiation.companies, ['Acme']);
});

test('una necesidad sin vencimiento queda después de las que sí vencen', () => {
  const groups = groupContentNeeds([
    { id: 'a', skill_id: 'x', skills: { name: 'Sin fecha' }, company_id: 'c', companies: { name: 'A' }, user_id: 'u', users: { full_name: 'U' }, source: 'assistant', due_at: null, created_at: '2030-01-01T00:00:00Z' },
    { id: 'b', skill_id: 'y', skills: { name: 'Con fecha' }, company_id: 'c', companies: { name: 'A' }, user_id: 'u2', users: { full_name: 'U2' }, source: 'diagnostic', due_at: '2030-05-01T00:00:00Z', created_at: '2030-01-02T00:00:00Z' },
  ]);
  assert.deepEqual(groups.map(group => group.skill_name), ['Con fecha', 'Sin fecha']);
});
