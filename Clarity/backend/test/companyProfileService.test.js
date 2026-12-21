import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompanyProfileService } from '../services/companyProfileService.js';

const actor = { id: 'admin', role: 'Admin', company_id: 'acme' };
const past = '2020-01-01T00:00:00Z';

function fakeDb(tables) {
  const selects = [];
  const inSizes = [];
  return {
    selects,
    inSizes,
    from(name) {
      let rows = tables[name];
      let head = false;
      let patch = null;
      const query = {
        select: (columns, options = {}) => { selects.push([name, columns]); head = Boolean(options.head); return query; },
        eq: (column, value) => { rows = rows.filter(row => row[column] === value); return query; },
        in: (column, values) => { inSizes.push(values.length); rows = rows.filter(row => values.includes(row[column])); return query; },
        range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
        order: () => query,
        update: values => { patch = values; return query; },
        maybeSingle: async () => {
          if (patch) rows.forEach(row => Object.assign(row, patch));
          return { data: rows[0] ?? null, error: null };
        },
        then: resolve => resolve(head ? { count: rows.length, data: null, error: null } : { data: rows, error: null }),
      };
      return query;
    },
  };
}

const tables = () => ({
  companies: [{ id: 'acme', name: 'Acme', description: 'd', plan_name: 'Pro', user_limit: 10, special_permissions: ['x'], workos_organization_id: 'org_secret' }],
  courses: [{ id: 'c1', owner_company_id: 'acme' }, { id: 'c2', owner_company_id: 'otra' }],
  users: [
    { id: 'u1', full_name: 'Ana', email: 'ana@x.co', position_id: 'pa', cargo: 'Analista', role: 'Usuario', status: 'active', company_id: 'acme' },
    { id: 'u2', full_name: 'Luis', email: 'luis@x.co', position_id: 'pa', cargo: 'Analista', role: 'Usuario', status: 'active', company_id: 'acme' },
    { id: 'u3', full_name: null, email: 'sin@x.co', position_id: null, cargo: null, role: 'Usuario', status: 'inactive', company_id: 'acme' },
    { id: 'u9', full_name: 'Ajena', email: 'a@otra.co', position_id: 'pj', cargo: 'Jefa', role: 'Usuario', status: 'active', company_id: 'otra' },
  ],
  learning_enrollments: [
    { user_id: 'u1', company_id: 'acme', origin: 'diagnostic', status: 'in_progress', due_at: past },
    { user_id: 'u1', company_id: 'acme', origin: 'self', status: 'completed', due_at: null },
    { user_id: 'u2', company_id: 'acme', origin: 'company', status: 'in_progress', due_at: null },
  ],
  diagnostic_exams: [
    { id: 'e1', user_id: 'u1', version: 1, status: 'approved', completed_at: '2026-02-01', created_at: '2026-02-01', correct_count: 1, total_count: 4 },
    { id: 'e2', user_id: 'u2', version: 1, status: 'approved', completed_at: null, created_at: '2026-03-01', correct_count: null, total_count: null },
  ],
  diagnostic_exam_questions: [
    { exam_id: 'e1', skill_id: 's1', is_correct: true }, { exam_id: 'e1', skill_id: 's1', is_correct: false },
    { exam_id: 'e1', skill_id: 's2', is_correct: false }, { exam_id: 'e1', skill_id: 's2', is_correct: false },
  ],
  company_positions: [
    { id: 'pa', name: 'Analista', company_id: 'acme' },
    { id: 'p1', name: 'Líder de datos', company_id: 'acme' },
    { id: 'pj', name: 'Jefa', company_id: 'otra' },
  ],
  skills: [
    { id: 's1', name: 'Excel', skill_subcategories: { name: 'Datos', skill_categories: { name: 'Técnicas' } } },
    { id: 's2', name: 'Liderazgo', skill_subcategories: { name: 'Gente', skill_categories: null } },
  ],
});

test('el perfil cuenta personas activas, cursos propios y cargos en uso, sin pedir el id de WorkOS', async () => {
  const db = fakeDb(tables());
  const profile = await createCompanyProfileService(db).profile(actor);
  assert.equal(profile.active_members, 2);
  assert.equal(profile.owned_courses, 1);
  assert.equal(profile.active_positions, 1);
  assert.deepEqual(profile.special_permissions, ['x']);
  assert.ok(!db.selects.some(([table, columns]) => table === 'companies' && columns.includes('workos_organization_id')));
});

test('el equipo informa si la empresa capacita a sus administradores', async () => {
  const off = await createCompanyProfileService(fakeDb(tables())).team(actor);
  assert.equal(off.adminsTrain, false);
  const data = tables();
  data.companies[0].admins_train = true;
  const on = await createCompanyProfileService(fakeDb(data)).team(actor);
  assert.equal(on.adminsTrain, true);
});

test('el resumen del equipo calcula plazos vencidos, diagnóstico pendiente, puntaje y brechas por persona', async () => {
  const { members } = await createCompanyProfileService(fakeDb(tables())).team(actor);
  const byId = Object.fromEntries(members.map(member => [member.id, member]));
  assert.equal(members.length, 3);
  assert.deepEqual(byId.u1.courses, { total: 2, active: 1, completed: 1, overdue: 1 });
  assert.equal(byId.u1.diagnostic.score, 25);
  assert.deepEqual(byId.u1.skills.map(skill => [skill.name, skill.score, skill.area]), [['Liderazgo', 0, 'Gente'], ['Excel', 50, 'Técnicas']]);
  assert.equal(byId.u1.gaps.length, 2);
  assert.equal(byId.u1.needsAttention, true);
  assert.equal(byId.u2.diagnostic.pending, true);
  assert.equal(byId.u2.courses.overdue, 0);
  assert.equal(byId.u3.name, 'sin@x.co');
  assert.equal(byId.u3.cargo, 'Sin cargo definido');
  assert.equal(byId.u3.needsAttention, false);
});

test('las tarjetas del laboratorio son solo de la empresa y con el puntaje de lo respondido', async () => {
  const { cards, fichas } = await createCompanyProfileService(fakeDb(tables())).laboratory(actor);
  assert.deepEqual(cards.map(card => [card.id, card.score, card.user.name]), [['e1', 25, 'Ana'], ['e2', null, 'Luis']]);
  assert.deepEqual(fichas.map(ficha => [ficha.user.id, ficha.totalQuestions, ficha.skillIds.length]), [['u2', 0, 0], ['u1', 4, 2]]);
  assert.ok(fichas.every(ficha => ficha.user.id !== 'u9'));
});

test('la ficha agrupa versiones de una persona y restringe detalle e informe a su empresa', async () => {
  const data = tables();
  data.diagnostic_exams.push(
    { id: 'e3', user_id: 'u1', version: 2, status: 'approved', job_title: 'Analista', created_at: '2026-04-01', completed_at: null },
    { id: 'e9', user_id: 'u9', version: 1, status: 'approved', created_at: '2026-04-01', completed_at: null },
  );
  const service = createCompanyProfileService(fakeDb(data));
  const { fichas } = await service.laboratory(actor);
  const ana = fichas.find(ficha => ficha.user.id === 'u1');
  assert.deepEqual(ana.versions.map(version => version.id), ['e3', 'e1']);
  assert.equal(ana.jobTitle, 'Analista');
  assert.ok(!fichas.some(ficha => ficha.user.id === 'u9'));
  await assert.rejects(service.laboratoryTarget(actor, 'u9'), { status: 404 });
  await assert.rejects(service.laboratoryVersion(actor, 'e9'), { status: 404 });
  await assert.rejects(service.laboratoryReport(actor, 'e9'), { status: 404 });
  const detail = await service.laboratoryVersion(actor, 'e1');
  assert.equal(detail.person.id, 'u1');
  assert.equal(detail.questions.length, 4);
});

test('el cargo se elige del catálogo de la empresa, solo toca a personas de la propia empresa y entrega el examen del cargo nuevo', async () => {
  const data = tables();
  const changed = [];
  const service = createCompanyProfileService(fakeDb(data), { onCargoChanged: (userId) => changed.push(userId) });
  await assert.rejects(service.updateCargo(actor, 'u1', '   '), { status: 400 });
  await assert.rejects(service.updateCargo(actor, 'u1', 'x'.repeat(121)), { status: 400 });
  await assert.rejects(service.updateCargo(actor, 'u9', 'Jefa de todo'), { status: 404 });
  await assert.rejects(service.updateCargo(actor, 'u1', 'Inventado'), { status: 400 });
  assert.deepEqual((await service.positions(actor)).positions.map(position => position.name), ['Analista', 'Líder de datos']);
  assert.equal(data.users.find(user => user.id === 'u9').position_id, 'pj');
  const updated = await service.updateCargo(actor, 'u1', '  Líder de datos ');
  assert.equal(updated.id, 'u1');
  assert.equal(updated.cargo, 'Líder de datos');
  assert.deepEqual(changed, ['u1'], 'solo el cambio que sí se guardó avisa para ajustar su examen');
  assert.equal(updated.reassessmentRequired, true);
});

test('con cientos de personas el resumen del equipo no se corta en 1000 filas ni arma direcciones enormes', async () => {
  const data = tables();
  const many = Array.from({ length: 250 }, (_, index) => ({ id: `p${index}`, full_name: `Persona ${String(index).padStart(3, '0')}`, email: `p${index}@x.co`, cargo: 'Analista', role: 'Usuario', status: 'active', company_id: 'acme' }));
  data.users = many;
  // 5 inscripciones por persona = 1250 filas: más que el corte de 1000 de la API.
  data.learning_enrollments = many.flatMap(user => Array.from({ length: 5 }, () => ({ user_id: user.id, company_id: 'acme', origin: 'self', status: 'completed', due_at: null })));
  data.diagnostic_exams = many.map((user, index) => ({ id: `x${index}`, user_id: user.id, status: 'approved', completed_at: '2026-02-01', created_at: '2026-02-01', correct_count: 3, total_count: 4 }));
  data.diagnostic_exam_questions = many.map((_, index) => ({ exam_id: `x${index}`, skill_id: 's1', is_correct: true }));
  const db = fakeDb(data);
  const { members } = await createCompanyProfileService(db).team(actor);
  assert.equal(members.length, 250);
  assert.ok(members.every(member => member.courses.total === 5 && member.courses.completed === 5 && member.diagnostic.score === 75));
  assert.ok(db.inSizes.length > 0 && db.inSizes.every(size => size <= 100), `.in() con demasiados ids: ${db.inSizes}`);
});

test('el contexto de una persona para el administrador no incluye su objetivo personal de aprendizaje', async () => {
  const examsService = {
    getTargetContext: async userId => ({
      worker: { id: userId },
      jobTitle: 'Analista',
      personalContext: { goalSummary: 'Quiero cambiar de empresa', projectContext: 'x', desiredOutcome: 'y', updatedAt: past },
      companyContext: { answers: { a: 1 } },
    }),
  };
  const service = createCompanyProfileService(fakeDb(tables()), { examsService });
  const context = await service.laboratoryTarget(actor, 'u1');
  assert.equal(context.personalContext, null);
  assert.equal(context.jobTitle, 'Analista');
  assert.deepEqual(context.companyContext.answers, { a: 1 });
  await assert.rejects(service.laboratoryTarget(actor, 'u9'), { status: 404 });
});
