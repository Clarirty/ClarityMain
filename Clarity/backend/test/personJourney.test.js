import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPersonJourney } from '../services/personJourney.js';
import { createLearningInsightsService } from '../services/learningInsightsService.js';

const skills = new Map([
  ['excel', { name: 'Excel', area: 'Técnicas' }],
  ['comunicacion', { name: 'Comunicación escrita', area: 'Blandas' }],
  ['negociacion', { name: 'Negociación', area: 'Comerciales' }],
]);
const exam = (version, date, results) => ({ version, date, correct: Object.values(results).reduce((sum, [c]) => sum + c, 0), total: Object.values(results).reduce((sum, [, t]) => sum + t, 0), skills: Object.fromEntries(Object.entries(results).map(([id, [correct, total]]) => [id, { correct, total }])) });

test('compara por competencia el primer y el último diagnóstico, y marca lo que practicó entre ambos', () => {
  const journey = buildPersonJourney({
    person: { id: 'u1', name: 'Ana', cargo: 'Analista' },
    exams: [
      exam(2, '2026-05-01T00:00:00Z', { excel: [4, 4], comunicacion: [1, 4] }),
      exam(1, '2026-01-01T00:00:00Z', { excel: [2, 4], comunicacion: [2, 4], negociacion: [1, 4] }),
    ],
    skills,
    courses: [
      { id: 'l1', title: 'Excel intermedio', status: 'completed', completedAt: '2026-03-01T00:00:00Z', skillIds: ['excel'] },
      { id: 'l2', title: 'Escribir correos', status: 'in_progress', completedAt: null, skillIds: ['comunicacion'] },
    ],
    challenges: [
      { id: 'd1', title: 'Las facturas del mes', competency: 'comunicación  escrita', runs: 2, firstScore: 40, bestScore: 80, completedAt: '2026-02-01T00:00:00Z' },
      { id: 'd2', title: 'El sprint del cierre', competency: 'Liderazgo', runs: 1, firstScore: null, bestScore: null, completedAt: null },
    ],
    challengesAssigned: 6,
    threshold: 70,
  });

  assert.deepEqual(journey.diagnostics, { count: 2, first: { date: '2026-01-01T00:00:00Z', overall: 42 }, latest: { date: '2026-05-01T00:00:00Z', overall: 63 }, change: 21 });
  const byName = Object.fromEntries(journey.competencies.map(item => [item.name, item]));
  // Excel: hizo el curso entre los dos exámenes y subió de 50 a 100.
  assert.deepEqual([byName.Excel.before, byName.Excel.after, byName.Excel.change, byName.Excel.verdict, byName.Excel.workedBetween], [50, 100, 50, 'improved', true]);
  assert.deepEqual(byName.Excel.courses, ['Excel intermedio']);
  // Comunicación: terminó un desafío (el nombre se reconoce sin tildes ni espacios de más), pero bajó: se muestra igual.
  assert.deepEqual([byName['Comunicación escrita'].verdict, byName['Comunicación escrita'].workedBetween], ['declined', true]);
  assert.deepEqual(byName['Comunicación escrita'].challenges, ['Las facturas del mes']);
  // Un curso en curso no cuenta como trabajado.
  assert.equal(byName['Comunicación escrita'].courses.length, 0);
  // Negociación: una sola medición, sin práctica.
  assert.deepEqual([byName['Negociación'].verdict, byName['Negociación'].worked, byName['Negociación'].after], ['one-measurement', false, null]);
  // Primero lo trabajado.
  assert.deepEqual(journey.competencies.slice(0, 2).map(item => item.name).sort(), ['Comunicación escrita', 'Excel']);
  assert.deepEqual(journey.summary, { worked: 2, measuredWorked: 2, improvedWorked: 1, declinedWorked: 1 });
  assert.deepEqual({ ...journey.activity.challenges, items: undefined }, { assigned: 6, started: 2, completed: 1, averageFirst: 40, averageBest: 80, items: undefined });
  assert.deepEqual([journey.activity.courses.completed, journey.activity.courses.inProgress], [1, 1]);
});

test('lo practicado después del último diagnóstico todavía no cuenta como reflejado', () => {
  const journey = buildPersonJourney({
    person: { id: 'u1', name: 'Ana' },
    exams: [exam(1, '2026-01-01T00:00:00Z', { excel: [1, 4] }), exam(2, '2026-02-01T00:00:00Z', { excel: [3, 4] })],
    skills,
    courses: [{ id: 'l1', title: 'Excel', status: 'completed', completedAt: '2026-04-01T00:00:00Z', skillIds: ['excel'] }],
    challenges: [],
    threshold: 70,
  });
  assert.deepEqual([journey.competencies[0].worked, journey.competencies[0].workedBetween], [true, false]);
  assert.equal(journey.summary.measuredWorked, 0);
});

test('sin diagnósticos ni actividad devuelve todo vacío, sin fallar', () => {
  const journey = buildPersonJourney({ person: { id: 'u1', name: 'Ana' }, exams: [], skills, courses: [], challenges: [], threshold: 70 });
  assert.deepEqual(journey.diagnostics, { count: 0, first: null, latest: null, change: null });
  assert.deepEqual(journey.competencies, []);
  assert.equal(journey.activity.challenges.averageFirst, null);
});

// ── Servicio: lee solo los datos de esa persona y de la empresa del admin.
const rows = {
  users: [{ id: 'u1', full_name: 'Ana', email: 'ana@x.co', cargo: 'Analista', company_id: 'acme' }],
  diagnostic_exams: [
    { id: 'e1', user_id: 'u1', job_title: 'Analista', version: 1, completed_at: '2026-01-01T00:00:00Z', correct_count: 1, total_count: 2 },
    { id: 'e2', user_id: 'u1', job_title: 'Analista', version: 2, completed_at: '2026-04-01T00:00:00Z', correct_count: 2, total_count: 2 },
    { id: 'e0', user_id: 'u1', job_title: 'Contador', version: 0, completed_at: '2025-06-01T00:00:00Z', correct_count: 0, total_count: 2 },
  ],
  diagnostic_exam_questions: [
    { id: 'q1', exam_id: 'e1', skill_id: 'excel', is_correct: true }, { id: 'q2', exam_id: 'e1', skill_id: 'excel', is_correct: false },
    { id: 'q3', exam_id: 'e2', skill_id: 'excel', is_correct: true }, { id: 'q4', exam_id: 'e2', skill_id: 'excel', is_correct: true },
  ],
  learning_enrollments: [{ id: 'l1', user_id: 'u1', company_id: 'acme', course_id: 'c1', origin: 'diagnostic', status: 'completed', due_at: null, completed_at: '2026-02-01T00:00:00Z', courses: { title: 'Excel intermedio' } }],
  course_skills: [{ course_id: 'c1', skill_id: 'excel' }],
  skills: [{ id: 'excel', skill: 'Excel', skill_subcategories: { name: 'Datos', skill_categories: { name: 'Técnicas' } } }],
  challenge_progress: [{ challenge_id: 'no-existe', runs: 1, first_score: 50, best_score: 90, completed_at: '2026-03-01T00:00:00Z', user_id: 'u1', company_id: 'acme' }],
  challenge_assignments: [{ user_id: 'u1', company_id: 'acme' }, { user_id: 'u1', company_id: 'acme' }],
};

function fakeDb({ missingChallenges = false } = {}) {
  return {
    from(table) {
      let list = rows[table];
      let head = false;
      const query = {
        select: (_columns, options) => { head = Boolean(options?.head); return query; },
        eq: (column, value) => { list = list.filter(row => !(column in row) || row[column] === value); return query; },
        in: (column, values) => { list = list.filter(row => values.includes(row[column])); return query; },
        order: () => query,
        maybeSingle: async () => ({ data: list[0] || null, error: null }),
        range: (from, to) => Promise.resolve({ data: list.slice(from, to + 1), error: null }),
        then: (resolve, reject) => {
          const result = missingChallenges && table.startsWith('challenge_') ? { data: null, error: { code: '42P01' } }
            : head ? { data: null, count: list.length, error: null } : { data: list, error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test('el servicio arma el antes y después de una persona de la empresa, sin exámenes de otro cargo', async () => {
  const journey = await createLearningInsightsService(fakeDb()).personJourney({ id: 'a0', role: 'Admin', company_id: 'acme' }, 'u1');
  assert.equal(journey.person.name, 'Ana');
  assert.equal(journey.diagnostics.count, 2);
  assert.deepEqual([journey.competencies[0].name, journey.competencies[0].before, journey.competencies[0].after, journey.competencies[0].workedBetween], ['Excel', 50, 100, true]);
  assert.equal(journey.activity.challenges.assigned, 2);
  assert.equal(journey.activity.challenges.items[0].title, 'Desafío');
  assert.equal(journey.activity.courses.items[0].origin, 'Diagnóstico');
});

test('solo el admin de la empresa y solo para personas de su empresa', async () => {
  const service = createLearningInsightsService(fakeDb());
  await assert.rejects(service.personJourney({ id: 'u9', role: 'Usuario', company_id: 'acme' }, 'u1'), { code: 'COMPANY_DASHBOARD_FORBIDDEN' });
  await assert.rejects(service.personJourney({ id: 'a1', role: 'Admin', company_id: 'otra' }, 'u1'), { code: 'PERSON_NOT_FOUND' });
});
