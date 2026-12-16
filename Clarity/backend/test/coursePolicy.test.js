import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { canReadCourse, canManageCourse, validatePublication, courseInputSchema, translateCourseError } from '../services/coursePolicy.js';

const owner = { id: randomUUID(), role: 'Admin', company_id: randomUUID() };
const colleague = { ...owner, id: randomUUID() };
const otherCompany = { id: randomUUID(), role: 'Admin', company_id: randomUUID() };
const developer = { id: randomUUID(), role: 'Developer' };
const course = { created_by: owner.id, owner_company_id: owner.company_id, status: 'draft', visibility: 'public', audience_company_ids: [owner.company_id] };
const input = { title: 'Comunicación escrita', description: 'Correos claros', competencies: ['Comunicación'], content_blocks: [{ type: 'rich_text', data: { text: 'Contenido' } }], status: 'published', visibility: 'public', audience_company_ids: [owner.company_id], due_days: 30 };

test('Developer gestiona todos los borradores; otras empresas no acceden a ellos', () => {
  assert.equal(canReadCourse(owner, course), true);
  assert.equal(canReadCourse(developer, course), true);
  assert.equal(canManageCourse(developer, course), true);
  for (const actor of [colleague, otherCompany]) {
    assert.equal(canReadCourse(actor, course), false);
    assert.equal(canManageCourse(actor, course), false);
  }
});

test('Developer puede gestionar cursos de proveedor en cualquier estado de revisión', () => {
  for (const review_status of ['draft', 'in_review', 'approved', 'rejected']) {
    const providerCourse = { ...course, provider_id: randomUUID(), review_status };
    assert.equal(canReadCourse(developer, providerCourse), true);
    assert.equal(canManageCourse(developer, providerCourse), true);
    assert.equal(canManageCourse(owner, providerCourse), false);
  }
});

test('un curso público limita lectores por organización y no concede edición al destinatario', () => {
  const shared = { ...course, status: 'published', owner_company_id: null };
  assert.equal(canReadCourse(colleague, shared), true);
  assert.equal(canManageCourse(colleague, shared), false);
  assert.equal(canReadCourse(otherCompany, shared), false);
});

test('un global publicado permite lectura; un archivado no aparece a destinatarios', () => {
  assert.equal(canReadCourse(otherCompany, { ...course, status: 'published', visibility: 'global' }), true);
  assert.equal(canManageCourse(otherCompany, { ...course, status: 'published', visibility: 'global' }), false);
  assert.equal(canReadCourse(otherCompany, { ...course, status: 'archived', visibility: 'global' }), false);
  assert.equal(canManageCourse(owner, { ...course, status: 'published', visibility: 'global' }), false);
  assert.equal(canManageCourse(owner, { ...course, status: 'published', audience_company_ids: [owner.company_id, otherCompany.company_id] }), false);
});

test('Admin no puede elegir audiencia de otra empresa ni publicar globalmente', () => {
  assert.throws(() => validatePublication(owner, { ...input, visibility: 'global' }), { code: 'GLOBAL_REQUIRES_DEVELOPER' });
  assert.throws(() => validatePublication(owner, { ...input, audience_company_ids: [otherCompany.company_id] }), { code: 'AUDIENCE_FORBIDDEN' });
});

test('publicar exige audiencia y contenido; el borrador admite contenido por preparar', () => {
  assert.throws(() => validatePublication(developer, { ...input, audience_company_ids: [] }), { code: 'AUDIENCE_REQUIRED' });
  assert.throws(() => validatePublication(owner, { ...input, content_blocks: [] }), { code: 'CONTENT_REQUIRED' });
  assert.doesNotThrow(() => validatePublication(owner, { ...input, status: 'draft', content_blocks: [], audience_company_ids: [] }));
});

test('la entrada elimina campos de identidad falsificados y rechaza metadatos inválidos', () => {
  const parsed = courseInputSchema.parse({ ...input, created_by: otherCompany.id, owner_company_id: otherCompany.company_id });
  assert.equal(parsed.created_by, undefined);
  assert.equal(parsed.owner_company_id, undefined);
  assert.equal(courseInputSchema.safeParse({ ...input, duration_hours: -1 }).success, false);
  assert.equal(courseInputSchema.safeParse({ ...input, title: ' ' }).success, false);
});

test('los errores de cupo y de audiencia tienen códigos útiles para la interfaz', () => {
  assert.equal(translateCourseError({ message: 'COURSE_LIMIT_REACHED' }).status, 409);
  assert.equal(translateCourseError({ message: 'AUDIENCE_REQUIRED' }).status, 400);
});

test('no se publican bloques vacíos ni quizzes con respuestas incompletas', () => {
  assert.throws(() => validatePublication(owner, { ...input, content_blocks: [{ type: 'rich_text', data: { text: '<p><br></p>' } }] }), { code: 'INCOMPLETE_CONTENT' });
  assert.throws(() => validatePublication(owner, { ...input, content_blocks: [{ type: 'quiz', data: { questions: [{ question: 'Pregunta', options: ['', 'B'], correctIndex: 0 }] } }] }), { code: 'INCOMPLETE_CONTENT' });
  assert.equal(courseInputSchema.safeParse({ ...input, content_blocks: [{ type: 'quiz', data: { questions: [{ question: 'Pregunta', options: ['A', 'B'], correctIndex: 3 }] } }] }).success, false);
});

test('la audiencia permite muchas empresas y elimina duplicados por identificador', () => {
  const companies = Array.from({ length: 250 }, () => randomUUID());
  const parsed = courseInputSchema.parse({ ...input, audience_company_ids: [...companies, companies[12], companies[19]] });
  assert.deepEqual(parsed.audience_company_ids, companies);
});

test('obligatorio: Developer publica siempre como sugerencia (global o para empresas elegidas) y el Admin elige', () => {
  const company = otherCompany.company_id;
  const global = validatePublication(developer, courseInputSchema.parse({ ...input, visibility: 'global', audience_company_ids: [company], mandatory: true }));
  assert.equal(global.mandatory, false);
  const chosen = validatePublication(developer, courseInputSchema.parse({ ...input, audience_company_ids: [company], mandatory: true }));
  assert.equal(chosen.mandatory, false);
  assert.equal(chosen.unlisted, false);
  assert.equal(validatePublication(owner, courseInputSchema.parse({ ...input, mandatory: true })).mandatory, true);
  assert.equal(validatePublication(owner, courseInputSchema.parse({ ...input, mandatory: false })).mandatory, false);
});

test('el plazo del curso va de 1 a 365 días y es obligatorio para publicarlo, no para el borrador', () => {
  assert.equal(courseInputSchema.parse({ ...input, due_days: undefined }).due_days, null);
  assert.equal(courseInputSchema.parse({ ...input, due_days: 30 }).due_days, 30);
  for (const due_days of [0, 366, 2.5, '10']) assert.equal(courseInputSchema.safeParse({ ...input, due_days }).success, false);
  // Sugerencia u obligatorio, de Clarity o de una empresa: sin plazo no se publica.
  assert.throws(() => validatePublication(owner, courseInputSchema.parse({ ...input, due_days: null })), { code: 'DUE_DAYS_REQUIRED' });
  assert.throws(() => validatePublication(developer, courseInputSchema.parse({ ...input, visibility: 'global', due_days: null })), { code: 'DUE_DAYS_REQUIRED' });
  assert.doesNotThrow(() => validatePublication(owner, courseInputSchema.parse({ ...input, status: 'draft', due_days: null })));
});

test('si Developer edita el curso de una empresa, se respeta si su admin lo dejó obligatorio o como sugerencia', () => {
  const previous = { owner_company_id: owner.company_id, mandatory: false, unlisted: true };
  const edited = validatePublication(developer, courseInputSchema.parse({ ...input, mandatory: true, unlisted: false }), { previous });
  assert.equal(edited.mandatory, false);
  assert.equal(edited.unlisted, true);
});

test('no listado: solo para cursos de empresa, excluye obligatorio y exige con quién compartirlo al publicar', () => {
  const person = randomUUID(), group = randomUUID();
  const shared = validatePublication(owner, courseInputSchema.parse({ ...input, unlisted: true, mandatory: true, recipient_user_ids: [person, person], recipient_group_ids: [group] }));
  assert.equal(shared.unlisted, true);
  assert.equal(shared.mandatory, false);
  assert.deepEqual(shared.recipient_user_ids, [person]);
  assert.throws(() => validatePublication(owner, courseInputSchema.parse({ ...input, unlisted: true })), { code: 'RECIPIENTS_REQUIRED' });
  assert.doesNotThrow(() => validatePublication(owner, courseInputSchema.parse({ ...input, status: 'draft', unlisted: true })));
  const listed = validatePublication(owner, courseInputSchema.parse({ ...input, unlisted: false, recipient_user_ids: [person] }));
  assert.deepEqual(listed.recipient_user_ids, []);
  const fromDeveloper = validatePublication(developer, courseInputSchema.parse({ ...input, audience_company_ids: [otherCompany.company_id], unlisted: true }));
  assert.equal(fromDeveloper.unlisted, false);
  assert.equal(fromDeveloper.mandatory, false);
  const global = validatePublication(developer, courseInputSchema.parse({ ...input, visibility: 'global', unlisted: true }));
  assert.equal(global.unlisted, false);
});
