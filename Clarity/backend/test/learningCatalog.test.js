import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createLearningService } from '../services/learningService.js';

const company = randomUUID(), user = randomUUID(), otherCompany = randomUUID();
const actor = { id: user, company_id: company };

// Base falsa: responde a las consultas del catálogo y guarda qué columnas se pidieron a `courses`.
function fakeDb({ syncError = null, unlisted = false, enrolled = false, owner = company, access = [] } = {}) {
  const asked = [];
  const rpcCalls = [];
  const course = { id: 'c1', title: 'Curso', status: 'published', visibility: 'public', owner_company_id: owner, audience_company_ids: [company, otherCompany], unlisted, skill_ids: [] };
  return {
    asked,
    rpcCalls,
    rpc: async (name, args) => { rpcCalls.push({ name, args }); return { data: 0, error: syncError }; },
    from(table) {
      if (table === 'course_catalog') {
        let columns = '';
        const query = {
          select: value => { columns = value; return query; }, eq: () => query, or: () => query,
          maybeSingle: async () => ({ data: { ...course, content_blocks: [] }, error: null }),
          then: resolve => {
            asked.push(columns);
            resolve({ data: [{ ...course, lesson_count: 7 }], error: null });
          },
        };
        return query;
      }
      if (table === 'companies') {
        const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { id: company, name: 'Empresa Azul' }, error: null }) };
        return query;
      }
      if (table === 'course_company_access') {
        const query = { select: () => query, eq: () => query, then: resolve => resolve({ data: access, error: null }) };
        return query;
      }
      const enrollment = { id: 'e1', course_id: 'c1', user_id: user, company_id: company, status: 'in_progress', origin: 'company' };
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: enrolled ? enrollment : null, error: null }), then: resolve => resolve({ data: enrolled ? [enrollment] : [], error: null }) };
      return query;
    },
  };
}

test('el catálogo cuenta las lecciones con lesson_count y no descarga el contenido de los cursos', async () => {
  const db = fakeDb();
  const { courses } = await createLearningService(db).catalog(actor);
  assert.equal(courses[0].lesson_count, 7);
  assert.equal(courses[0].company_name, 'Empresa Azul');
  assert.equal('owner_company_id' in courses[0], false);
  assert.ok(db.asked.every(columns => !columns.includes('content_blocks')));
});

test('la persona no recibe los ids de las empresas con acceso al curso', async () => {
  const { courses } = await createLearningService(fakeDb()).catalog(actor);
  assert.equal(courses.length, 1);
  assert.equal('audience_company_ids' in courses[0], false);
  assert.ok(!JSON.stringify(courses).includes(otherCompany));
});

test('al abrir el catálogo se le asignan a la persona los cursos obligatorios de su empresa que le falten', async () => {
  const db = fakeDb();
  await createLearningService(db).catalog(actor);
  assert.deepEqual(db.rpcCalls, [{ name: 'sync_mandatory_courses', args: { p_user_id: user, p_company_id: company } }]);
});

test('si no se pueden asignar los cursos obligatorios, el error se propaga', async () => {
  await assert.rejects(createLearningService(fakeDb({ syncError: { code: '42501', message: 'denegado' } })).catalog(actor));
});

test('un curso no listado no aparece en el catálogo ni se abre si la persona no lo tiene asignado', async () => {
  const hidden = createLearningService(fakeDb({ unlisted: true }));
  assert.equal((await hidden.catalog(actor)).courses.length, 0);
  await assert.rejects(hidden.readCourse(actor, 'c1'), { code: 'COURSE_NOT_FOUND' });
  const assigned = createLearningService(fakeDb({ unlisted: true, enrolled: true }));
  assert.equal((await assigned.catalog(actor)).courses.length, 1);
  assert.equal((await assigned.readCourse(actor, 'c1')).id, 'c1');
});

test('un curso de Clarity que la empresa dejó como no listado solo lo ve quien lo tiene asignado; para otra empresa sigue igual', async () => {
  const hidden = createLearningService(fakeDb({ owner: null, access: [{ course_id: 'c1', mode: 'unlisted' }] }));
  assert.equal((await hidden.catalog(actor)).courses.length, 0);
  await assert.rejects(hidden.readCourse(actor, 'c1'), { code: 'COURSE_NOT_FOUND' });
  const assigned = createLearningService(fakeDb({ owner: null, access: [{ course_id: 'c1', mode: 'unlisted' }], enrolled: true }));
  assert.equal((await assigned.catalog(actor)).courses.length, 1);
  const suggested = createLearningService(fakeDb({ owner: null, access: [{ course_id: 'c1', mode: 'mandatory' }] }));
  assert.equal((await suggested.catalog(actor)).courses.length, 1);
  // El campo `unlisted` del curso es de su empresa dueña: no oculta el curso a las demás.
  const foreign = createLearningService(fakeDb({ owner: otherCompany, unlisted: true }));
  assert.equal((await foreign.catalog(actor)).courses.length, 1);
});

test('la persona no recibe cómo se comparte el curso (no listado u obligatorio)', async () => {
  const { courses } = await createLearningService(fakeDb()).catalog(actor);
  assert.equal('unlisted' in courses[0], false);
  const course = await createLearningService(fakeDb()).readCourse(actor, 'c1');
  assert.equal('unlisted' in course, false);
});
