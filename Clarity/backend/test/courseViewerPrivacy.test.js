import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createCourseManagementService } from '../services/courseManagementService.js';

const mine = randomUUID();
const other = randomUUID();
const third = randomUUID();
const quiz = { id: 'q1', type: 'quiz', data: { questions: [{ question: '¿Uno?', options: ['a', 'b'], correctIndex: 1, rationale: 'porque sí' }] } };
const text = { id: 't1', type: 'rich_text', data: { text: '<p>Hola</p>' } };

const base = { status: 'published', content_blocks: [text, quiz], creation_key: 'k', created_by: 'autor', provider_id: null, course_skills: [] };
const courses = [
  // Un curso global de Clarity que ve cualquier empresa.
  { ...base, id: 'global', title: 'Global', visibility: 'global', owner_company_id: null, audience_company_ids: [] },
  // Un curso de otra empresa, compartido con la mía y con una tercera.
  { ...base, id: 'shared', title: 'Compartido', visibility: 'public', owner_company_id: other, audience_company_ids: [other, mine, third] },
  // Un curso propio de mi empresa, que mi Admin puede gestionar.
  { ...base, id: 'own', title: 'Propio', visibility: 'public', owner_company_id: mine, audience_company_ids: [mine] },
];

function fakeDb() {
  let rows = courses;
  // Como PostgREST: con una lista de columnas solo salen esas columnas.
  const project = columns => {
    if (!columns || columns.includes('*')) return;
    const wanted = columns.split(',').map(column => column.trim()).filter(column => /^\w+$/.test(column));
    rows = rows.map(row => Object.fromEntries(wanted.filter(column => column in row).map(column => [column, row[column]])));
  };
  const query = {
    select: columns => { project(columns); return query; }, or: () => query, order: () => query,
    eq: (column, value) => { rows = rows.filter(row => row[column] === value); return query; },
    in: (column, values) => { rows = rows.filter(row => values.includes(row[column])); return query; },
    range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    then: (resolve) => resolve({ data: rows, error: null }),
  };
  return { from: (table) => { rows = table === 'companies' ? [{ id: mine, name: 'Mi empresa' }, { id: other, name: 'Otra empresa' }] : courses; return query; } };
}

const service = createCourseManagementService(fakeDb());
const admin = { id: 'admin-1', role: 'Admin', company_id: mine };
const developer = { id: 'dev-1', role: 'Developer', company_id: null };
const answers = course => JSON.stringify(course.content_blocks);

test('un Admin que solo puede leer un curso no recibe las respuestas de los quizzes ni datos internos', async () => {
  const course = await service.viewCourse(admin, 'global');
  assert.ok(!answers(course).includes('correctIndex') && !answers(course).includes('porque sí'));
  assert.equal(course.content_blocks[0].data.text, '<p>Hola</p>');
  for (const key of ['created_by', 'owner_company_id', 'creation_key']) assert.equal(key in course, false);
});

test('de la audiencia de un curso ajeno solo ve su propia empresa', async () => {
  const course = await service.viewCourse(admin, 'shared');
  assert.deepEqual(course.audience_company_ids, [mine]);
  assert.ok(!JSON.stringify(course).includes(other) && !JSON.stringify(course).includes(third));
});

test('un Admin sí recibe completo el curso que puede gestionar, para poder editarlo', async () => {
  const course = await service.viewCourse(admin, 'own');
  assert.ok(answers(course).includes('correctIndex'));
  assert.equal(course.owner_company_id, mine);
});

test('el equipo de Clarity ve todos los cursos completos', async () => {
  for (const id of ['global', 'shared', 'own']) {
    const course = await service.viewCourse(developer, id);
    assert.ok(answers(course).includes('correctIndex'));
    assert.ok('owner_company_id' in course);
  }
});

test('Developer recibe nombre de empresa y borradores de otras cuentas en el catálogo', async () => {
  const list = await service.list(developer);
  assert.equal(list.find(course => course.id === 'own').company_name, 'Mi empresa');
  assert.ok(list.every(course => course.can_manage));
});

test('la lista de un Admin tampoco expone las audiencias ajenas ni datos internos de los cursos que solo lee', async () => {
  const list = await service.list(admin);
  const shared = list.find(course => course.id === 'shared');
  assert.deepEqual(shared.audience_company_ids, [mine]);
  assert.equal('created_by' in shared, false);
  assert.equal(list.find(course => course.id === 'own').owner_company_id, mine);
  assert.ok(list.every(course => !('content_blocks' in course)));
});

test('un curso que no es visible para esa persona sigue respondiendo que no existe', async () => {
  const stranger = { id: 'x', role: 'Admin', company_id: randomUUID() };
  await assert.rejects(service.viewCourse(stranger, 'own'), { status: 404, code: 'COURSE_NOT_FOUND' });
});
