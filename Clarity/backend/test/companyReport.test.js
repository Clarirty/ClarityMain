import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCompanyReport } from '../services/companyReport.js';

const skills = new Map([
  ['excel', { name: 'Excel', area: 'Herramientas' }],
  ['sql', { name: 'SQL', area: 'Herramientas' }],
  ['lider', { name: 'Liderazgo', area: 'Habilidades blandas' }],
]);
const exam = (version, results, date = `2026-0${version}-10`) => {
  const entries = Object.entries(results);
  return { version, date, correct: entries.reduce((sum, [, [correct]]) => sum + correct, 0), total: entries.reduce((sum, [, [, total]]) => sum + total, 0), skills: Object.fromEntries(entries.map(([id, [correct, total]]) => [id, { correct, total }])) };
};
const person = (id, name, cargo, exams, extra = {}) => ({ id, name, cargo, pending: false, courses: { active: 0, completed: 0, overdue: 0 }, exams, ...extra });

// Ana mejora (excel 40 -> 90, liderazgo 40 -> 60); Luis empeora (excel 80 -> 40, liderazgo 80 -> 80); Eva rinde una vez; Raúl nunca.
const people = [
  person('ana', 'Ana', 'Analista', [exam(1, { excel: [2, 5], lider: [2, 5] }), exam(2, { excel: [9, 10], lider: [3, 5] })]),
  person('luis', 'Luis', 'Contador', [exam(1, { excel: [4, 5], lider: [4, 5] }), exam(2, { excel: [2, 5], lider: [4, 5] })]),
  person('eva', 'Eva', 'Contador', [exam(1, { excel: [3, 5], sql: [5, 5] })], { courses: { active: 2, completed: 1, overdue: 1 } }),
  person('raul', 'Raúl', null, [], { pending: true }),
];
const report = (filters) => buildCompanyReport({ people, skills, filters });

test('sin diagnósticos no hay nada que comparar ni se inventan promedios', () => {
  const empty = buildCompanyReport({ people: [person('a', 'A', 'X', [], { pending: true })], skills });
  assert.equal(empty.summary.assessed, 0);
  assert.equal(empty.summary.average.current, null);
  assert.deepEqual(empty.trend, []);
  assert.deepEqual(empty.competencies, []);
  assert.deepEqual(empty.levels.map(level => level.count), [0, 0, 0, 0, 1]);
});

test('el resumen compara a las mismas personas entre su último diagnóstico y el anterior', () => {
  const { summary } = report();
  assert.equal(summary.people, 4);
  assert.equal(summary.assessed, 3);
  assert.equal(summary.pending, 1);
  assert.equal(summary.coverage, 75);
  // Ana: 40 -> 80 (+40). Luis: 80 -> 60 (-20). Eva solo tiene uno y no entra en el cambio.
  assert.equal(summary.average.change, 10);
  assert.equal(summary.average.trend, 'up');
  assert.equal(summary.average.repeaters, 2);
  assert.deepEqual([summary.improved, summary.declined, summary.steady], [1, 1, 0]);
  assert.equal(summary.average.current, Math.round((80 + 60 + 80) / 3));
});

test('quién mejoró y quién empeoró, con su antes, ahora y el cambio', () => {
  const { movers } = report();
  assert.deepEqual(movers.people.improved.map(item => [item.name, item.previous, item.current, item.change]), [['Ana', 40, 80, 40]]);
  assert.deepEqual(movers.people.declined.map(item => [item.name, item.previous, item.current, item.change]), [['Luis', 80, 60, -20]]);
});

test('cada competencia trae su valor actual, el anterior de las mismas personas y el cambio', () => {
  const excel = report().competencies.find(item => item.id === 'excel');
  assert.equal(excel.current, Math.round((90 + 40 + 60) / 3));
  // Ana 40 -> 90 (+50) y Luis 80 -> 40 (-40): cambio medio +5 entre quienes tienen anterior.
  assert.equal(excel.change, 5);
  assert.equal(excel.trend, 'up');
  assert.equal(excel.previous, 60);
  assert.equal(excel.below, 2);
  const sql = report().competencies.find(item => item.id === 'sql');
  assert.deepEqual([sql.current, sql.previous, sql.change, sql.trend], [100, null, null, null]);
});

test('las competencias salen de la más débil a la más fuerte', () => {
  const names = report().competencies.map(item => item.name);
  assert.deepEqual(names, ['Excel', 'Liderazgo', 'SQL']); // 63 %, 70 %, 100 %
});

test('la tendencia del equipo promedia cada ronda de diagnósticos con cuántas personas la hicieron', () => {
  assert.deepEqual(report().trend, [
    { round: 1, average: Math.round((40 + 80 + 80) / 3), people: 3 },
    { round: 2, average: Math.round((80 + 60) / 2), people: 2 },
  ]);
});

test('los niveles cuentan personas por su último resultado y aparte las que no tienen diagnóstico', () => {
  const levels = Object.fromEntries(report().levels.map(level => [level.key, level.count]));
  // Ana 80 y Eva 80 (excelente), Luis 60 (en desarrollo), Raúl sin diagnóstico.
  assert.deepEqual(levels, { excellent: 2, good: 0, developing: 1, critical: 0, none: 1 });
});

test('las áreas y los cargos resumen dónde están las brechas', () => {
  const { areas, cargos } = report();
  const soft = areas.find(item => item.name === 'Habilidades blandas');
  assert.equal(soft.bands.low, 0);
  assert.equal(soft.peopleBelow, 1); // solo Ana (60); Luis tiene 80 y Eva no fue evaluada en liderazgo.
  const accountants = cargos.find(item => item.name === 'Contador');
  assert.deepEqual([accountants.people, accountants.assessed, accountants.atRisk], [2, 2, 2]);
  assert.equal(cargos.find(item => item.name === 'Sin cargo definido').pending, 1);
});

test('los filtros acotan personas, cargo y área, y el área recalcula los resultados solo con sus competencias', () => {
  assert.equal(report({ cargo: 'Contador' }).summary.people, 2);
  assert.equal(report({ person: 'ana' }).summary.average.current, 80);
  const tools = report({ area: 'Herramientas' });
  assert.deepEqual(tools.competencies.map(item => item.id).sort(), ['excel', 'sql']);
  // Ana en herramientas: solo Excel (40 -> 90).
  assert.equal(tools.movers.people.improved.find(item => item.name === 'Ana').current, 90);
  // Las opciones de los filtros no se encogen al filtrar.
  assert.equal(tools.filters.people.length, 4);
  assert.deepEqual(tools.filters.areas, ['Habilidades blandas', 'Herramientas']);
});

test('el aprendizaje en marcha suma cursos activos, completados y vencidos', () => {
  assert.deepEqual(report().courses, { active: 2, completed: 1, overdue: 1, completionRate: 33 });
});

test('el mapa de calor cruza personas y competencias con el resultado y el anterior de cada celda', () => {
  const { matrix } = report();
  // Columnas: primero el área más débil; dentro del área, la competencia más débil.
  assert.deepEqual(matrix.columns.map(column => column.id), ['lider', 'excel', 'sql']); // blandas 70 % < herramientas 82 %
  assert.deepEqual(matrix.columns.map(column => column.area), ['Habilidades blandas', 'Herramientas', 'Herramientas']);
  assert.deepEqual(matrix.columns.find(column => column.id === 'excel'), { id: 'excel', name: 'Excel', area: 'Herramientas', average: 63, previous: 60, change: 5, trend: 'up', people: 3 });
  // Filas: de menor a mayor resultado; quien aún no tiene diagnóstico va al final y sin celdas.
  assert.deepEqual(matrix.rows.map(row => [row.name, row.overall]), [['Luis', 60], ['Ana', 80], ['Eva', 80], ['Raúl', null]]);
  const luis = matrix.rows.find(row => row.id === 'luis');
  assert.deepEqual(luis.cells.excel, { score: 40, previous: 80 });
  assert.equal(luis.change, -20);
  const eva = matrix.rows.find(row => row.id === 'eva');
  assert.deepEqual(eva.cells.sql, { score: 100, previous: null });
  assert.equal(eva.cells.lider, undefined);
  assert.deepEqual(matrix.rows.at(-1), { id: 'raul', name: 'Raúl', cargo: 'Sin cargo definido', pending: true, overall: null, change: null, cells: {} });
});

test('el mapa de calor respeta los filtros', () => {
  const { matrix } = report({ cargo: 'Contador', area: 'Herramientas' });
  assert.deepEqual(matrix.columns.map(column => column.id), ['excel', 'sql']);
  assert.deepEqual(matrix.rows.map(row => row.id), ['luis', 'eva']);
});

test('people e impact entregan trazabilidad por persona y brechas cerradas', () => {
  const { people: audit, impact } = report();
  const ana = audit.find(item => item.id === 'ana');
  assert.equal(ana.versionsCount, 2);
  assert.deepEqual(ana.exams.map(item => [item.version, item.overall]), [[1, 40], [2, 80]]);
  assert.equal(ana.gapsCount, 1);
  assert.equal(ana.skillDetails[0].id, 'lider');
  assert.equal(ana.skillDetails[0].previous, 40);

  const eva = audit.find(item => item.id === 'eva');
  assert.equal(eva.courses.completed, 1);
  assert.equal(eva.courses.overdue, 1);
  assert.equal(eva.needsAttention, true);

  assert.equal(impact.gapsClosed, 1); // Ana: Excel pasó de 40 (<70) a 90 (>=70).
  assert.equal(impact.withCompletedCourse.count, 1);
  assert.equal(impact.withCompletedCourse.average, 80);
  assert.equal(impact.withoutCompletedCourse.count, 2);
});

test('el resumen de un grupo solo cuenta a sus integrantes, pero los filtros siguen ofreciendo a todo el equipo', () => {
  const people = [person('p1', 'Ana', 'Analista', []), person('p2', 'Luis', 'Contador', []), person('p3', 'Eva', 'Analista', [])];
  const report = buildCompanyReport({ people, filters: { memberIds: new Set(['p1', 'p3']) } });
  assert.equal(report.summary.people, 2);
  assert.deepEqual(report.people.map(item => item.id).sort(), ['p1', 'p3']);
  assert.equal(report.filters.people.length, 3);
});

test('cada área lleva la lista de todas sus subcategorías que llega de la taxonomía, o una lista vacía', () => {
  const subcategoriesByArea = new Map([['Herramientas', ['Datos', 'Ofimática']]]);
  const built = buildCompanyReport({ people, skills, subcategoriesByArea });
  assert.deepEqual(built.areas.find(area => area.name === 'Herramientas').subcategories, ['Datos', 'Ofimática']);
  assert.deepEqual(built.areas.find(area => area.name === 'Habilidades blandas').subcategories, []);
});
