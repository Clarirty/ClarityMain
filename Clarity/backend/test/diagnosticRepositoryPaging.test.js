import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseDiagnosticRepository } from '../services/diagnostic/diagnosticRepository.js';

// Base falsa que guarda cada consulta (tabla, ids pedidos, rangos) y responde por páginas como la API real.
function fakeDb({ examCount = 0, questionsPerExam = 0 } = {}) {
  const log = { inCalls: [], ranges: [] };
  const exams = Array.from({ length: examCount }, (_, index) => ({ id: `e${String(index).padStart(5, '0')}`, user_id: `u${index}`, version: 1 }));
  return {
    log,
    from(table) {
      let ids = null;
      const query = {
        select: () => query,
        order: () => query,
        in: (_column, values) => { ids = values; log.inCalls.push({ table, size: values.length }); return query; },
        range: async (from, to) => {
          log.ranges.push([table, from, to]);
          if (table === 'diagnostic_exams') return { data: exams.slice(from, to + 1), error: null };
          const rows = (ids || []).flatMap(id => Array.from({ length: questionsPerExam }, () => ({ exam_id: id, skill_id: 's1' })));
          return { data: rows.slice(from, to + 1), error: null };
        },
        then: resolve => resolve({ data: (ids || []).map(id => ({ id, full_name: id, email: '', company_id: null, companies: null })), error: null }),
      };
      return query;
    },
  };
}

test('listExams lee todos los exámenes por páginas, no solo los primeros 1000', async () => {
  const db = fakeDb({ examCount: 1205 });
  const exams = await createSupabaseDiagnosticRepository(db).listExams();
  assert.equal(exams.length, 1205);
  assert.deepEqual(db.log.ranges.map(([, from]) => from), [0, 500, 1000]);
});

test('listQuestionSummaries pide los ids en grupos de 100 y trae solo examen y competencia', async () => {
  const db = fakeDb({ questionsPerExam: 2 });
  const ids = Array.from({ length: 250 }, (_, index) => `e${index}`);
  const rows = await createSupabaseDiagnosticRepository(db).listQuestionSummaries(ids);
  assert.deepEqual(db.log.inCalls.map(call => call.size), [100, 100, 50]);
  assert.equal(rows.length, 500);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['exam_id', 'skill_id']);
});

test('getUsers también pide los ids en grupos de 100', async () => {
  const db = fakeDb();
  const users = await createSupabaseDiagnosticRepository(db).getUsers(Array.from({ length: 230 }, (_, index) => `u${index}`));
  assert.deepEqual(db.log.inCalls.map(call => call.size), [100, 100, 30]);
  assert.equal(users.length, 230);
});
