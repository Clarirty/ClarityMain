import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLearningInsightsService } from '../services/learningInsightsService.js';

const admin = { id: 'a0', role: 'Admin', company_id: 'acme' };
const rows = {
  companies: [{ id: 'acme', admins_train: false }],
  users: [
    { id: 'u1', full_name: 'Ana', email: 'ana@x.co', cargo: 'Analista', role: 'Usuario' },
    { id: 'u2', full_name: 'Luis', email: 'luis@x.co', cargo: 'Analista', role: 'Usuario' },
    { id: 'u3', full_name: 'Sin examen', email: 'z@x.co', cargo: null, role: 'Usuario' },
  ],
  diagnostic_exams: [
    { id: 'e1', user_id: 'u1', version: 1, status: 'approved', completed_at: '2026-01-01', correct_count: 1, total_count: 2 },
    { id: 'e2', user_id: 'u1', version: 2, status: 'approved', completed_at: '2026-03-01', correct_count: 2, total_count: 2 },
    { id: 'e3', user_id: 'u2', version: 1, status: 'approved', completed_at: null, correct_count: null, total_count: null },
  ],
  diagnostic_exam_questions: [
    { id: 'q1', exam_id: 'e1', skill_id: 's1', is_correct: true }, { id: 'q2', exam_id: 'e1', skill_id: 's1', is_correct: false },
    { id: 'q3', exam_id: 'e2', skill_id: 's1', is_correct: true }, { id: 'q4', exam_id: 'e2', skill_id: 's1', is_correct: true },
  ],
  skills: [{ id: 's1', skill: 'Excel', skill_subcategories: { name: 'Datos', skill_categories: { name: 'Técnicas' } } }],
  // Taxonomía completa: "Ofimática" no está en ningún examen y "Vacía" no tiene habilidades.
  skill_categories: [{ name: 'Técnicas', skill_subcategories: [
    { name: 'Ofimática', skills: [{ id: 's9' }] },
    { name: 'Datos', skills: [{ id: 's1' }] },
    { name: 'Vacía', skills: [] },
  ] }],
  learning_enrollments: [
    { id: 'l1', user_id: 'u1', origin: 'diagnostic', status: 'in_progress', due_at: '2020-01-01T00:00:00Z' },
    { id: 'l2', user_id: 'u1', origin: 'self', status: 'completed', due_at: null },
    { id: 'l3', user_id: 'u2', origin: 'company', status: 'in_progress', due_at: null },
  ],
};

// Base falsa mínima: select/eq/in/order/range devuelven las filas de la tabla.
function fakeDb() {
  return {
    from(table) {
      let list = rows[table];
      const query = {
        select: () => query, eq: () => query, order: () => query,
        maybeSingle: () => Promise.resolve({ data: list[0] ?? null, error: null }),
        in: (column, values) => { list = list.filter(row => values.includes(row[column])); return query; },
        range: (from, to) => Promise.resolve({ data: list.slice(from, to + 1), error: null }),
        then: resolve => resolve({ data: list, error: null }),
      };
      return query;
    },
  };
}

test('el informe de empresa reparte a cada persona sus propios exámenes e inscripciones', async () => {
  const report = await createLearningInsightsService(fakeDb()).companyReport(admin, {});
  const row = id => report.matrix.rows.find(item => item.id === id);
  // Ana: dos exámenes (50 % y luego 100 %), así que mejora 50 puntos. Luis: examen sin completar. La tercera persona: nada.
  assert.equal(row('u1').overall, 100);
  assert.equal(row('u1').change, 50);
  assert.equal(row('u2').pending, true);
  assert.equal(row('u2').overall, null);
  assert.equal(row('u3').pending, false);
  assert.equal(row('u3').overall, null);
  assert.deepEqual(report.summary, { ...report.summary, people: 3, assessed: 1, pending: 1, improved: 1 });
  const anaAudit = report.people.find(item => item.id === 'u1');
  assert.equal(report.competencies[0].subcategory, 'Datos');
  // El área trae todas sus subcategorías con habilidades, evaluadas o no, para mostrar las "sin evaluar".
  assert.deepEqual(report.areas.find(area => area.name === 'Técnicas').subcategories, ['Datos', 'Ofimática']);
  assert.equal(anaAudit.skillDetails[0].subcategory, 'Datos');
  assert.equal(anaAudit.email, 'ana@x.co');
  assert.equal(anaAudit.courses.items.length, 2);
  assert.equal(anaAudit.courses.overdue, 1);
});

test('el informe se rechaza para quien no es administrador de una empresa', async () => {
  await assert.rejects(createLearningInsightsService(fakeDb()).companyReport({ id: 'u', role: 'Usuario', company_id: 'acme' }, {}), { code: 'COMPANY_DASHBOARD_FORBIDDEN' });
});
