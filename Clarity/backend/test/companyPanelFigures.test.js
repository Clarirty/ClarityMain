import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLearningInsightsService } from '../services/learningInsightsService.js';

// Base falsa que imita a Supabase: aplica eq/in, cuenta con head y corta en 1000 filas lo que se pide sin range.
function fakeDb(tables) {
  return {
    from(table) {
      let list = tables[table] || [];
      let head = false;
      let ranged = false;
      const query = {
        select: (_columns, options = {}) => { head = Boolean(options.head); return query; },
        eq: (column, value) => { list = list.filter(row => row[column] === value); return query; },
        in: (column, values) => { list = list.filter(row => values.includes(row[column])); return query; },
        order: () => query,
        range: (from, to) => { ranged = true; return Promise.resolve({ data: list.slice(from, to + 1), error: null }); },
        maybeSingle: () => Promise.resolve({ data: list[0] ?? null, error: null }),
        then: (resolve) => resolve(head ? { count: list.length, data: null, error: null } : { data: ranged ? list : list.slice(0, 1000), error: null }),
      };
      return query;
    },
  };
}

const admin = { id: 'boss', role: 'Admin', company_id: 'acme' };
const person = (id, extra = {}) => ({ id, full_name: `Persona ${id}`, email: `${id}@x.co`, cargo: 'Analista', role: 'Usuario', status: 'active', company_id: 'acme', ...extra });

test('el panel cuenta a todas las personas aunque pasen de 1000 y deja fuera a inactivos y a otras empresas', async () => {
  const users = Array.from({ length: 1200 }, (_, index) => person(`u${index}`));
  users.push(person('baja', { status: 'inactive' }), person('ajena', { company_id: 'otra' }));
  const enrollments = Array.from({ length: 1500 }, (_, index) => ({ id: `e${index}`, user_id: `u${index % 1200}`, course_id: 'c1', origin: 'company', status: 'in_progress', created_at: '2026-01-01', due_at: null, company_id: 'acme', courses: { id: 'c1', title: 'Excel' } }));
  enrollments.push({ id: 'ebaja', user_id: 'baja', course_id: 'c1', origin: 'company', status: 'in_progress', created_at: '2026-01-02', due_at: '2020-01-01T00:00:00Z', company_id: 'acme', courses: { id: 'c1', title: 'Excel' } });
  const needs = Array.from({ length: 1100 }, (_, index) => ({ id: `n${index}`, company_id: 'acme', status: 'open' }));
  const db = fakeDb({ companies: [{ id: 'acme', admins_train: false }], users, learning_enrollments: enrollments, learning_content_needs: needs, diagnostic_exams: [] });

  const { stats, alert } = await createLearningInsightsService(db).company(admin);
  assert.equal(stats.employees, 1200);
  assert.equal(stats.activeCourses, 1500);
  assert.equal(stats.contentNeeds, 1100);
  // La asignación vencida era de una persona dada de baja: no cuenta como alerta.
  assert.equal(stats.alerts, 0);
  assert.equal(alert, null);
});

test('el panel no cuenta al Admin que no se capacita, y sí cuando la empresa lo capacita', async () => {
  const tables = adminsTrain => ({
    companies: [{ id: 'acme', admins_train: adminsTrain }],
    users: [person('u1'), person('boss', { role: 'Admin' })],
    learning_enrollments: [{ id: 'e1', user_id: 'boss', course_id: 'c1', origin: 'company', status: 'in_progress', created_at: '2026-01-01', due_at: null, company_id: 'acme', courses: { id: 'c1', title: 'Excel' } }],
    learning_content_needs: [], diagnostic_exams: [],
  });
  const without = await createLearningInsightsService(fakeDb(tables(false))).company(admin);
  assert.equal(without.stats.employees, 1);
  assert.equal(without.stats.activeCourses, 0);
  const withAdmin = await createLearningInsightsService(fakeDb(tables(true))).company(admin);
  assert.equal(withAdmin.stats.employees, 2);
  assert.equal(withAdmin.stats.activeCourses, 1);
});

test('el informe cuenta a todas las personas aunque pasen de 1000 y no pone al Admin como «sin diagnóstico»', async () => {
  const users = Array.from({ length: 1100 }, (_, index) => person(`u${index}`));
  users.push(person('boss', { role: 'Admin' }));
  const tables = adminsTrain => ({ companies: [{ id: 'acme', admins_train: adminsTrain }], users, diagnostic_exams: [], diagnostic_exam_questions: [], skills: [], skill_categories: [], learning_enrollments: [] });

  const without = await createLearningInsightsService(fakeDb(tables(false))).companyReport(admin, {});
  assert.equal(without.summary.people, 1100);
  assert.equal(without.levels.find(level => level.key === 'none').count, 1100);
  assert.ok(!without.people.some(item => item.id === 'boss'));

  const withAdmin = await createLearningInsightsService(fakeDb(tables(true))).companyReport(admin, {});
  assert.equal(withAdmin.summary.people, 1101);
  assert.ok(withAdmin.people.some(item => item.id === 'boss'));
});
