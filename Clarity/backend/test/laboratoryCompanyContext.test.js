import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createLaboratoryExamService } from '../services/diagnostic/laboratoryExamService.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { createSupabaseDiagnosticRepository } from '../services/diagnostic/diagnosticRepository.js';
import { createMemoryDiagnosticRepository } from './helpers/memoryDiagnosticRepository.js';

const ana = randomUUID(), sola = randomUUID(), comm = randomUUID();
const users = [
  { id: ana, full_name: 'Ana Pérez', email: 'ana@distribuidora.co', company_id: 'c1', company_name: 'Distribuidora Andina', workos_organization_id: 'org_andina' },
  { id: sola, full_name: 'Sin Empresa', email: 'sola@x.co', company_id: null, company_name: null, workos_organization_id: null },
];
const skills = [{ id: comm, skill: 'Comunicación efectiva', description: 'd', categoryName: 'Blandas', subcategoryName: 'Interpersonal' }];
const question = (skill_id, n) => ({ skill_id, skill_name: 'x', question: `Pregunta ${n}`, options: ['a', 'b', 'c', 'd'], correct_index: 1, rationale: `Porque ${n}`, facet: 'f', difficulty: 'intermedia' });

const completedContext = {
  completedAt: '2026-01-01T00:00:00Z',
  answers: {},
  profile: { objectives: [{ text: 'Reducir errores de despacho', target: '30 %', deadline: null }], gaps: ['Errores al registrar inventario'], team: {}, values: [], tools: ['SAP', 'Zoho CRM'] },
};

let repo, generateCalls, loaderCalls;
const build = (loadCompanyBrief) => createLaboratoryExamService(repo, {
  generate: async (args) => { generateCalls.push(args); return args.skills.map((skill) => question(skill.id, 1)); },
  loadCompanyBrief,
});

beforeEach(() => {
  repo = createMemoryDiagnosticRepository({ users, skills });
  generateCalls = [];
  loaderCalls = [];
});

test('con contexto suficiente, el generador recibe el resumen y la respuesta dice que se usó, sin mostrar su texto', async () => {
  const service = build(async (user) => { loaderCalls.push(user.workos_organization_id); return buildCompanyBrief(completedContext); });
  const result = await service.generateDiagnosticExam({ userId: ana, jobTitle: 'Auxiliar de bodega', skillIds: [comm] });

  assert.deepEqual(loaderCalls, ['org_andina']);
  assert.deepEqual(generateCalls[0].company.herramientas, ['SAP', 'Zoho CRM']);
  assert.equal(result.context.used, true);
  assert.equal(result.context.source, 'profile');
  assert.equal(result.context.hash.length, 64);
  assert.doesNotMatch(JSON.stringify(result), /Zoho|SAP|despacho/);
});

test('si la empresa no tiene contexto suficiente, el examen se genera solo con el cargo', async () => {
  const service = build(async () => buildCompanyBrief({ completedAt: null }));
  const result = await service.generateDiagnosticExam({ userId: ana, jobTitle: 'Auxiliar de bodega', skillIds: [comm] });
  assert.equal(generateCalls[0].company, null);
  assert.deepEqual(result.context, { used: false, source: 'none', reason: 'no_context', hash: null });
});

test('sin cargador configurado (comportamiento anterior) se genera igual, sin contexto', async () => {
  const service = createLaboratoryExamService(repo, { generate: async (args) => { generateCalls.push(args); return args.skills.map((skill) => question(skill.id, 1)); } });
  const result = await service.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista', skillIds: [comm] });
  assert.equal(generateCalls[0].company, null);
  assert.equal(result.context.used, false);
});

test('si leer el contexto falla, el examen se genera igual y se avisa el motivo', async () => {
  const silent = console.error;
  console.error = () => {};
  try {
    const service = build(async () => { throw new Error('base caída'); });
    const result = await service.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista', skillIds: [comm] });
    assert.equal(generateCalls.length, 1);
    assert.equal(generateCalls[0].company, null);
    assert.equal(result.context.reason, 'error');
    assert.equal(result.questions.length, 1);
  } finally { console.error = silent; }
});

test('una persona sin empresa se genera sin contexto', async () => {
  const service = build(async (user) => (user.workos_organization_id ? buildCompanyBrief(completedContext) : buildCompanyBrief(null)));
  const result = await service.generateDiagnosticExam({ userId: sola, jobTitle: 'Analista', skillIds: [comm] });
  assert.equal(generateCalls[0].company, null);
  assert.equal(result.context.reason, 'no_context');
});

test('regenerar una competencia usa el mismo contexto de la empresa', async () => {
  const service = build(async () => buildCompanyBrief(completedContext));
  await service.regenerateCompetency({ userId: ana, jobTitle: 'Auxiliar de bodega', skillId: comm });
  assert.deepEqual(generateCalls[0].company.herramientas, ['SAP', 'Zoho CRM']);
});

test('el repositorio trae el id de organización de la empresa de la persona, pero la ficha de la persona no lo expone', async () => {
  let selected = '';
  const db = {
    from: () => {
      const query = {
        select: (columns) => { selected = columns; return query; },
        in: () => query,
        then: (resolve) => resolve({ data: [{ id: ana, full_name: 'Ana', email: 'a@x.co', company_id: 'c1', companies: { name: 'Andina', workos_organization_id: 'org_andina' } }], error: null }),
      };
      return query;
    },
  };
  const [user] = await createSupabaseDiagnosticRepository(db).getUsers([ana]);
  assert.match(selected, /workos_organization_id/);
  assert.equal(user.workos_organization_id, 'org_andina');
  assert.equal(user.company_name, 'Andina');

  const service = createLaboratoryExamService(createMemoryDiagnosticRepository({ users, skills }));
  await service.saveDefinitiveExam({ userId: ana, jobTitle: 'Analista', skillIds: [comm], questions: [question(comm, 1)] });
  const [card] = await service.getAllExams();
  assert.equal(JSON.stringify(card).includes('org_andina'), false);
});
