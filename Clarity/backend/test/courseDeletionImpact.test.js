import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createCourseManagementService } from '../services/courseManagementService.js';

// Antes de confirmar un borrado, la pantalla pregunta cuántas personas tienen el curso.
const mine = randomUUID();
const other = randomUUID();
const tables = {
  course_catalog: [
    { id: 'own', status: 'published', visibility: 'public', owner_company_id: mine, audience_company_ids: [mine], provider_id: null, created_by: 'admin-1' },
    { id: 'foreign', status: 'published', visibility: 'public', owner_company_id: other, audience_company_ids: [other], provider_id: null, created_by: 'x' },
    { id: 'provider', status: 'draft', provider_id: randomUUID(), review_status: 'draft', created_by: null },
  ],
  learning_enrollments: [
    { course_id: 'own', status: 'in_progress' },
    { course_id: 'own', status: 'completed' },
    { course_id: 'own', status: 'in_progress' },
    { course_id: 'foreign', status: 'completed' },
  ],
};

function fakeDb() {
  return {
    from(table) {
      let rows = tables[table] ?? [];
      const query = {
        select: () => query,
        eq: (column, value) => { rows = rows.filter(row => row[column] === value); return query; },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  };
}

const service = createCourseManagementService(fakeDb());
const admin = { id: 'admin-1', role: 'Admin', company_id: mine };
const developer = { id: 'dev-1', role: 'Developer', company_id: null };

test('cuenta las personas que tienen el curso, en curso y terminado', async () => {
  assert.deepEqual(await service.deletionImpact(admin, 'own'), { status: 'published', enrollments: 3, completed: 1, inProgress: 2 });
});

test('un curso sin inscritos no tiene nada que perder', async () => {
  assert.deepEqual(await service.deletionImpact(developer, 'provider'), { status: 'draft', enrollments: 0, completed: 0, inProgress: 0 });
});

test('solo quien puede gestionar el curso ve el impacto (no revela datos de otra empresa)', async () => {
  await assert.rejects(service.deletionImpact(admin, 'foreign'), { status: 404 });
  await assert.rejects(service.deletionImpact(admin, 'provider'), { status: 404 });
  assert.equal((await service.deletionImpact(developer, 'foreign')).enrollments, 1);
});
