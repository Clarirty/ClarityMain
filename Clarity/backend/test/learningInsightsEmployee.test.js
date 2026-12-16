import test from 'node:test';
import assert from 'node:assert/strict';
import { createLearningInsightsService } from '../services/learningInsightsService.js';

/** Base en memoria: filtra por eq, not-is-null, in, ordena y limita, como lo hace el servicio al consultar. */
function fakeDb(tables) {
  return {
    from(table) {
      const state = { filters: [], order: null, limit: null, single: false };
      const run = () => {
        let rows = (tables[table] || []).filter(row => state.filters.every(filter => filter(row)));
        if (state.order) rows = [...rows].sort((a, b) => (a[state.order.column] - b[state.order.column]) * (state.order.ascending ? 1 : -1));
        if (state.limit !== null) rows = rows.slice(0, state.limit);
        return { data: state.single ? (rows[0] ?? null) : rows, error: null };
      };
      const query = {
        select: () => query,
        eq: (column, value) => { state.filters.push(row => row[column] === value); return query; },
        not: (column, operator, value) => { state.filters.push(row => (operator === 'is' && value === null ? row[column] !== null && row[column] !== undefined : true)); return query; },
        in: (column, values) => { state.filters.push(row => values.includes(row[column])); return query; },
        order: (column, { ascending = true } = {}) => { state.order = { column, ascending }; return query; },
        limit: count => { state.limit = count; return query; },
        maybeSingle: () => { state.single = true; return query; },
        then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
      };
      return query;
    },
  };
}

const actor = { id: 'ana', company_id: 'acme' };
const DAY = 86_400_000;
const daysAgo = days => new Date(Date.now() - days * DAY).toISOString();
const daysAhead = days => new Date(Date.now() + days * DAY).toISOString();

const tables = (overrides = {}) => ({
  learning_enrollments: [
    { id: 'en1', user_id: 'ana', company_id: 'acme', course_id: 'c1', origin: 'diagnostic', status: 'in_progress', due_at: daysAhead(5), created_at: 2, courses: { title: 'Excel Básico', course_skills: [{ skills: { name: 'Excel' } }] } },
    { id: 'en2', user_id: 'ana', company_id: 'acme', course_id: 'c2', origin: 'company', status: 'in_progress', due_at: null, created_at: 1, courses: { title: 'Liderazgo' } },
  ],
  diagnostic_exams: [
    { id: 'e1', user_id: 'ana', version: 1, status: 'completed', completed_at: daysAgo(60), correct_count: 4, total_count: 10, approved_at: daysAgo(70) },
    { id: 'e2', user_id: 'ana', version: 2, status: 'completed', completed_at: daysAgo(10), correct_count: 7, total_count: 10, approved_at: daysAgo(20) },
  ],
  diagnostic_exam_questions: [
    ...[true, false, false, false, true].map((ok, i) => ({ exam_id: 'e1', skill_id: i < 3 ? 'excel' : 'lider', is_correct: ok })),
    ...[true, true, true, false, false].map((ok, i) => ({ exam_id: 'e2', skill_id: i < 3 ? 'excel' : 'lider', is_correct: ok })),
  ],
  skills: [{ id: 'excel', name: 'Excel' }, { id: 'lider', name: 'Liderazgo' }],
  companies: [{ id: 'acme', diagnostic_exam_due_days: null }],
  ...overrides,
});

test('el panel compara el último diagnóstico con el anterior y con el primero', async () => {
  const result = await createLearningInsightsService(fakeDb(tables())).employee(actor);
  assert.equal(result.diagnosticExams.initial, 40);
  assert.equal(result.diagnosticExams.current, 70);
  assert.equal(result.diagnosticExams.improvement, 30);
  assert.equal(result.diagnosticExams.trend, 'up');
  assert.equal(result.diagnosticExams.changeSincePrevious, 30);
  assert.deepEqual(result.skills.find(skill => skill.subject === 'Excel'), { subject: 'Excel', A: 100, B: 33 });
});

test('el panel trae la línea de evolución y la competencia más fuerte y la más débil', async () => {
  const result = await createLearningInsightsService(fakeDb(tables())).employee(actor);
  assert.deepEqual(result.diagnosticExams.history.map(entry => [entry.version, entry.overall]), [[1, 40], [2, 70]]);
  assert.deepEqual(result.diagnosticExams.best, { name: 'Excel', score: 100 });
  assert.deepEqual(result.diagnosticExams.worst, { name: 'Liderazgo', score: 0 });
  assert.equal(result.diagnosticExams.threshold, 70);
});

test('si el desempeño bajó, el panel lo dice con sentido descendente', async () => {
  const worse = tables({ diagnostic_exams: [
    { id: 'e1', user_id: 'ana', version: 1, status: 'completed', completed_at: daysAgo(60), correct_count: 8, total_count: 10 },
    { id: 'e2', user_id: 'ana', version: 2, status: 'completed', completed_at: daysAgo(10), correct_count: 5, total_count: 10 },
  ] });
  const result = await createLearningInsightsService(fakeDb(worse)).employee(actor);
  assert.equal(result.diagnosticExams.improvement, -30);
  assert.equal(result.diagnosticExams.trend, 'down');
  assert.equal(result.diagnosticExams.trendSincePrevious, 'down');
});

test('el examen pendiente aparece en las próximas tareas con la fecha límite que fijó el administrador', async () => {
  const pending = tables({
    diagnostic_exams: [{ id: 'e3', user_id: 'ana', version: 1, status: 'approved', completed_at: null, approved_at: daysAgo(2), created_at: daysAgo(3) }],
    companies: [{ id: 'acme', diagnostic_exam_due_days: 6 }],
  });
  const result = await createLearningInsightsService(fakeDb(pending)).employee(actor);
  const exam = result.upcomingTasks.find(task => task.id === 'exam-e3');
  assert.equal(exam.title, 'Examen diagnóstico');
  assert.equal(exam.type, 'exam');
  const days = (Date.parse(exam.date) - Date.now()) / DAY;
  assert.ok(Math.abs(days - 4) < 0.01, `faltan ${days} días`);
  assert.equal(result.diagnosticExams.pending.dueAt, exam.date);
  // Las tareas con fecha van primero y por fecha.
  assert.deepEqual(result.upcomingTasks.map(task => task.id), ['exam-e3', 'en1', 'en2']);
});

test('sin plazo definido por el administrador el examen pendiente no tiene fecha límite', async () => {
  const pending = tables({ diagnostic_exams: [{ id: 'e3', user_id: 'ana', version: 1, status: 'approved', completed_at: null, approved_at: daysAgo(2) }] });
  const result = await createLearningInsightsService(fakeDb(pending)).employee(actor);
  const exam = result.upcomingTasks.find(task => task.id === 'exam-e3');
  assert.equal(exam.date, null);
  // Lo que no tiene fecha queda al final y no cuenta como "próximo vencimiento".
  assert.equal(result.upcomingTasks.at(-1).date, null);
  assert.equal(result.stats.pendingCourses, 1);
});

test('un examen con el plazo vencido se marca como urgente', async () => {
  const late = tables({
    diagnostic_exams: [{ id: 'e3', user_id: 'ana', version: 1, status: 'approved', completed_at: null, approved_at: daysAgo(10) }],
    companies: [{ id: 'acme', diagnostic_exam_due_days: 3 }],
  });
  const result = await createLearningInsightsService(fakeDb(late)).employee(actor);
  assert.equal(result.upcomingTasks.find(task => task.id === 'exam-e3').type, 'urgent');
});

test('rendimiento devuelve la evolución real entre exámenes y los cursos de la persona', async () => {
  const result = await createLearningInsightsService(fakeDb(tables())).performance(actor);
  assert.equal(result.hasData, true);
  assert.deepEqual(result.history.map(point => point.overall), [40, 70]);
  assert.equal(result.kpis.changeSinceStart, 30);
  assert.deepEqual(result.courses, { completed: 0, inProgress: 2 });
});

test('rendimiento sin exámenes completados no inventa datos', async () => {
  const result = await createLearningInsightsService(fakeDb(tables({ diagnostic_exams: [] }))).performance(actor);
  assert.equal(result.hasData, false);
  assert.equal(result.kpis, null);
});

test('en un examen automático el plazo corre desde que se abrió; sin abrir no hay fecha, y no se usa la fecha de asignación', async () => {
  const base = { id: 'e3', user_id: 'ana', version: 1, status: 'approved', completed_at: null, approved_at: daysAgo(20), created_at: daysAgo(20), source: 'auto_company' };
  const company = [{ id: 'acme', diagnostic_exam_due_days: 6 }];

  const unopened = await createLearningInsightsService(fakeDb(tables({ diagnostic_exams: [{ ...base, first_opened_at: null }], companies: company }))).employee(actor);
  assert.equal(unopened.upcomingTasks.find(task => task.id === 'exam-e3').date, null);
  assert.notEqual(unopened.upcomingTasks.find(task => task.id === 'exam-e3').type, 'urgent', 'sin abrir no puede estar vencido');

  const opened = await createLearningInsightsService(fakeDb(tables({ diagnostic_exams: [{ ...base, first_opened_at: daysAgo(2) }], companies: company }))).employee(actor);
  const days = (Date.parse(opened.upcomingTasks.find(task => task.id === 'exam-e3').date) - Date.now()) / DAY;
  assert.ok(Math.abs(days - 4) < 0.01, `faltan ${days} días`);
});
