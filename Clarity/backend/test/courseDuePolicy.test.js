import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourseManagementService } from '../services/courseManagementService.js';

function fakeDb({ row = { diagnostic_exam_due_days: 30 } } = {}) {
  const updates = [];
  const db = {
    updates,
    from(table) {
      assert.equal(table, 'companies');
      const query = {
        update: patch => { updates.push({ patch, filters: [] }); return query; },
        eq: (column, value) => { updates.at(-1).filters.push([column, value]); return query; },
        select: () => query,
        maybeSingle: async () => ({ data: row, error: null }),
      };
      return query;
    },
  };
  return db;
}

test('el administrador de la empresa define el plazo del examen diagnóstico (el de los cursos lo trae cada curso)', async () => {
  const db = fakeDb({ row: { diagnostic_exam_due_days: 7 } });
  const result = await createCourseManagementService(db).setDuePolicy({ role: 'Admin', company_id: 'c1' }, { course_days: 21, exam_days: 7 });
  assert.deepEqual(result, { exam_days: 7 });
  assert.deepEqual(db.updates[0], { patch: { diagnostic_exam_due_days: 7 }, filters: [['id', 'c1']] });
});

test('dejar el plazo vacío quita la política: vuelve a no haber vencimiento', async () => {
  const db = fakeDb({ row: { diagnostic_exam_due_days: null } });
  const result = await createCourseManagementService(db).setDuePolicy({ role: 'Admin', company_id: 'c1' }, { exam_days: null });
  assert.deepEqual(result, { exam_days: null });
  assert.deepEqual(db.updates[0].patch, { diagnostic_exam_due_days: null });
});

test('Developer y las personas sin rol de administrador no pueden fijar el plazo de una empresa', async () => {
  const service = createCourseManagementService(fakeDb());
  for (const actor of [{ role: 'Developer', company_id: null }, { role: 'Employee', company_id: 'c1' }, { role: 'Admin', company_id: null }]) {
    await assert.rejects(service.setDuePolicy(actor, { exam_days: null }), { code: 'DUE_POLICY_FORBIDDEN' });
  }
});
