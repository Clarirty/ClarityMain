import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBankAdminService } from '../services/diagnostic/banks/bankAdminService.js';
import { createBankService } from '../services/diagnostic/banks/bankService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { createGenerationProcessor } from '../services/diagnostic/banks/generationWorker.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';
import { isVerifyPrompt, judge, questionsFor, skillIdsIn } from './helpers/fakeGemini.js';

const company = { id: 'c-1', name: 'Distribuidora Andina', workos_organization_id: 'org_1' };
const other = { id: 'c-2', name: 'Textiles', workos_organization_id: 'org_2' };
const context = {
  completedAt: '2026-01-01T00:00:00Z', answers: {},
  profile: { objectives: [{ text: 'Reducir errores de despacho', target: null, deadline: null }], gaps: ['Errores al registrar inventario'], team: {}, values: [], tools: ['SAP'] },
};
const SKILLS = [{ id: 'sk-1', skill: 'Orden operativo', description: 'd', categoryName: 'Operación' }, { id: 'sk-2', skill: 'Trabajo en equipo', description: 'd', categoryName: 'Personas' }];
const DEV = 'dev-1';

let clock, repo, audit, banks, admin, processor, contexts;

let geminiCalls = 0;
const gemini = async (prompt) => {
  if (isVerifyPrompt(prompt)) return judge(prompt);
  geminiCalls += 1;
  return JSON.stringify({ competencies: skillIdsIn(prompt).map((id) => ({ skill_id: id, questions: questionsFor(id, `a${geminiCalls}`) })) });
};

const build = (options = {}) => {
  clock = Date.parse('2026-06-01T12:00:00Z');
  contexts = { org_1: context };
  repo = createMemoryBankRepository({
    now: () => clock, companies: [company, other],
    employeeRecords: { 'c-1': [{ email: 'a@x.co', cargo: 'Auxiliar de Bodega' }, { email: 'b@x.co', cargo: 'Auxiliar de Bodega' }, { email: 'c@x.co', cargo: 'Contador' }], 'c-2': [{ email: 't@t.co', cargo: 'Operario' }] },
  });
  repo.state.userNames[DEV] = 'Laura Developer';
  audit = createAuditRecorder(repo);
  banks = createBankService({ repo, audit, buildBrief: buildCompanyBrief, loadCompanyContext: async (org) => contexts[org] ?? null, ...options.bank });
  admin = createBankAdminService({ repo, audit, bankService: banks, getSkills: async (ids) => SKILLS.filter((skill) => ids.includes(skill.id)), now: () => clock });
  processor = createGenerationProcessor({
    repo, audit, now: () => clock, random: () => 0,
    resolveSkillIds: async () => SKILLS.map((skill) => skill.id), getSkills: async (ids) => SKILLS.filter((skill) => ids.includes(skill.id)),
    executePrompt: async (prompt, opts) => { opts.meta.model = 'gemini-test'; return gemini(prompt); },
  });
};
beforeEach(() => build());

const drain = async () => { for (let i = 0; i < 20; i += 1) { if (!(await processor.runOnce('w'))) break; clock += 30000; } };
const generate = async (keys) => { const result = await banks.requestBankGeneration({ companyId: 'c-1', positionKeys: keys, requestedBy: DEV }); await drain(); return result; };
const bankOf = (key, status) => repo.state.banks.find((bank) => bank.position_key === key && (!status || bank.status === status));
const actions = () => repo.state.events.map((event) => event.action);

test('el repositorio en memoria sigue teniendo los mismos métodos que el de Supabase', async () => {
  const { createSupabaseBankRepository } = await import('../services/diagnostic/banks/bankRepository.js');
  const real = Object.keys(createSupabaseBankRepository({ db: {}, authDb: () => ({}) })).sort();
  const memory = Object.keys(repo).filter((name) => typeof repo[name] === 'function').sort();
  assert.deepEqual(memory, real);
});

test('la vista general junta la planta por cargo, la publicación automática, la cuota y lo que hay en cola', async () => {
  await banks.requestBankGeneration({ companyId: 'c-1', requestedBy: DEV });
  const view = await admin.overview('c-1');

  assert.equal(view.company.name, 'Distribuidora Andina');
  assert.deepEqual(view.autoPublish, { enabled: true, pausedAt: null, pausedReason: null, pausedBy: null });
  assert.deepEqual(view.quota, { pausedUntil: null });
  assert.deepEqual(view.queue, { pending: 3, failed: 0 });
  assert.deepEqual(view.positions.map((position) => [position.name, position.people, position.state]), [['Auxiliar de Bodega', 2, 'generating'], ['Contador', 1, 'generating']]);
  await assert.rejects(admin.overview('no-existe'), { status: 404 });
});

test('el detalle de un banco muestra preguntas, competencias, contexto usado, origen, trabajos, llamadas y eventos', async () => {
  await generate(['auxiliar de bodega']);
  const bank = bankOf('auxiliar de bodega');
  const detail = await admin.getBankDetail(bank.id);

  assert.equal(detail.status, 'ready');
  assert.deepEqual(detail.skills.map((skill) => skill.name), ['Orden operativo', 'Trabajo en equipo']);
  assert.equal(detail.origin.createdBy, 'Laura Developer');
  assert.equal(detail.origin.requestedVia, 'bulk_button');
  assert.equal(detail.context.source, 'profile');
  assert.match(detail.context.hash, /^[0-9a-f]{64}$/);
  assert.deepEqual(detail.variants.map((variant) => [variant.variantNo, variant.status, variant.questions.length]), [[1, 'ready', 6], [2, 'ready', 6]]);
  const question = detail.variants[0].questions[0];
  assert.equal(question.skillName, 'Orden operativo');
  assert.equal(question.options.length, 4);
  assert.equal(question.flagged, false);
  assert.deepEqual(detail.jobs.map((job) => [job.variantNo, job.status]).sort(), [[1, 'succeeded'], [2, 'succeeded']]);
  assert.equal(detail.runs.length, 4, 'por variante: generar y verificar');
  assert.deepEqual([...new Set(detail.runs.map((run) => run.promptVersion))].sort(), ['exam-v3', 'verify-v1']);
  assert.ok(detail.runs.every((run) => run.model === 'gemini-test' && run.outcome === 'ok' && run.accepted === 2));
  const kinds = new Set(detail.events.map((event) => event.action));
  for (const action of ['bank_generation_requested', 'job_started', 'gemini_call', 'variant_ready', 'bank_ready']) assert.ok(kinds.has(action), action);
  assert.equal(detail.events.find((event) => event.action === 'bank_generation_requested').actorName, 'Laura Developer');
  await assert.rejects(admin.getBankDetail('no-existe'), { status: 404 });
});

test('la cola pone primero lo vivo, luego lo fallido, cuenta por estado y muestra la pausa solo si sigue vigente', async () => {
  await generate(['contador']);
  await banks.requestBankGeneration({ companyId: 'c-1', positionKeys: ['auxiliar de bodega'], requestedBy: DEV });
  await repo.setQuotaPause('gemini', new Date(clock + 600000).toISOString(), 'quota');

  const queue = await admin.listQueue({ companyId: 'c-1' });
  assert.deepEqual(queue.counts, { succeeded: 1, queued: 2 });
  assert.deepEqual(queue.jobs.map((job) => job.status), ['queued', 'queued', 'succeeded']);
  assert.equal(queue.jobs[0].positionName, 'Auxiliar de Bodega');
  assert.ok(queue.quota.pausedUntil);

  clock += 3600000;
  assert.deepEqual((await admin.listQueue({ companyId: 'c-1' })).quota, { pausedUntil: null });
});

test('marcar una pregunta guarda el motivo, deja el evento y no deja marcarla dos veces', async () => {
  await generate(['contador']);
  const question = repo.state.questions[0];

  const result = await admin.flagQuestion({ questionId: question.id, flaggedBy: DEV, reason: 'El escenario es ambiguo' });
  assert.deepEqual(result, { questionId: question.id, flagged: true });
  assert.ok(repo.state.questions[0].flagged_at);
  assert.equal(repo.state.questions[0].flag_reason, 'El escenario es ambiguo');
  const event = repo.state.events.find((item) => item.action === 'question_flagged');
  assert.equal(event.subject_id, question.id);
  assert.equal(event.company_id, 'c-1');
  assert.equal(event.details.variant_no, 1);
  assert.doesNotMatch(JSON.stringify(event), /Escenario sk/);

  await assert.rejects(admin.flagQuestion({ questionId: question.id, flaggedBy: DEV, reason: 'otra vez' }), { status: 409, code: 'ALREADY_FLAGGED' });
  await assert.rejects(admin.flagQuestion({ questionId: 'no-existe', flaggedBy: DEV, reason: 'no está' }), { status: 404 });
});

test('un motivo inválido no cambia nada', async () => {
  await generate(['contador']);
  const question = repo.state.questions[0];
  const before = repo.state.events.length;
  for (const reason of ['', 'ab', 'x'.repeat(201), 'avisar a persona@empresa.com']) {
    await assert.rejects(admin.flagQuestion({ questionId: question.id, flaggedBy: DEV, reason }), { status: 400, code: 'INVALID_REASON' });
  }
  assert.equal(repo.state.questions[0].flagged_at, null);
  assert.equal(repo.state.events.length, before);
});

test('regenerar un banco listo lo retira con su motivo y pide uno nuevo con el origen "retry"', async () => {
  await generate(['auxiliar de bodega']);
  const old = bankOf('auxiliar de bodega');

  const result = await admin.regenerateBank({ bankId: old.id, requestedBy: DEV, reason: 'Preguntas muy generales' });

  assert.equal(result.action, 'enqueued');
  assert.equal(repo.state.banks.find((bank) => bank.id === old.id).status, 'retired');
  const fresh = bankOf('auxiliar de bodega', 'generating');
  assert.notEqual(fresh.id, old.id);
  assert.equal(fresh.requested_via, 'retry');
  assert.equal(repo.state.jobs.filter((job) => job.bank_id === fresh.id && job.status === 'queued').length, 2);
  assert.ok(actions().includes('bank_retired'));
});

test('regenerar un banco que falló no necesita motivo ni retira nada', async () => {
  await banks.requestBankGeneration({ companyId: 'c-1', positionKeys: ['contador'], requestedBy: DEV });
  const failed = bankOf('contador');
  await repo.updateBank(failed.id, { status: 'failed' });

  const result = await admin.regenerateBank({ bankId: failed.id, requestedBy: DEV });
  assert.equal(result.action, 'enqueued');
  assert.equal(bankOf('contador', 'generating').requested_via, 'retry');
  assert.equal(repo.state.banks.find((bank) => bank.id === failed.id).status, 'failed');
  assert.ok(!actions().includes('bank_retired'));
});

test('regenerar exige motivo si el banco estaba activo, y un banco retirado no se regenera', async () => {
  await generate(['contador']);
  const bank = bankOf('contador');
  await assert.rejects(admin.regenerateBank({ bankId: bank.id, requestedBy: DEV, reason: '' }), { status: 400, code: 'INVALID_REASON' });
  assert.equal(bankOf('contador').status, 'ready', 'sin motivo no se retira');

  await admin.regenerateBank({ bankId: bank.id, requestedBy: DEV, reason: 'Cambió el contexto' });
  await assert.rejects(admin.regenerateBank({ bankId: bank.id, requestedBy: DEV, reason: 'otra vez' }), { status: 409, code: 'BANK_ALREADY_RETIRED' });
  await assert.rejects(admin.regenerateBank({ bankId: 'no-existe', requestedBy: DEV, reason: 'no está' }), { status: 404 });
});

test('regenerar un banco sin contexto lo vuelve a pedir con el contexto vigente de la empresa', async () => {
  contexts.org_1 = null; // sin contexto: el banco se genera solo con el cargo
  await generate(['contador']);
  const old = bankOf('contador');
  assert.equal(old.context_snapshot_id, null);

  contexts.org_1 = context; // la empresa completó su información
  await admin.regenerateBank({ bankId: old.id, requestedBy: DEV, reason: 'Ya hay contexto' });
  const fresh = bankOf('contador', 'generating');
  assert.notEqual(fresh.id, old.id);
  assert.ok(fresh.context_snapshot_id, 'el banco nuevo sí lleva contexto');
  assert.equal(repo.state.banks.find((bank) => bank.id === old.id).status, 'retired');
});

test('pausar la publicación automática exige motivo, deja evento y repetir el mismo estado no duplica nada', async () => {
  await assert.rejects(admin.setAutoPublish({ companyId: 'c-1', enabled: false, reason: '', actorId: DEV }), { status: 400, code: 'INVALID_REASON' });
  assert.equal((await admin.getAutoPublish('c-1')).enabled, true);

  const paused = await admin.setAutoPublish({ companyId: 'c-1', enabled: false, reason: 'Revisar preguntas antes', actorId: DEV });
  assert.deepEqual([paused.enabled, paused.pausedReason, paused.pausedBy], [false, 'Revisar preguntas antes', 'Laura Developer']);
  assert.ok(paused.pausedAt);
  await admin.setAutoPublish({ companyId: 'c-1', enabled: false, reason: 'otra vez', actorId: DEV });
  assert.equal(actions().filter((action) => action === 'auto_publish_paused').length, 1);

  const resumed = await admin.setAutoPublish({ companyId: 'c-1', enabled: true, actorId: DEV });
  assert.deepEqual(resumed, { enabled: true, pausedAt: null, pausedReason: null, pausedBy: null });
  assert.equal(actions().filter((action) => action === 'auto_publish_resumed').length, 1);

  await assert.rejects(admin.setAutoPublish({ companyId: 'no-existe', enabled: true }), { status: 404 });
  await assert.rejects(admin.setAutoPublish({ companyId: 'c-1', enabled: 'si' }), { status: 400, code: 'INVALID_STATE' });
});

test('el registro de eventos filtra por empresa y acción, limita el tamaño y valida lo que recibe', async () => {
  await generate(['contador']);
  await banks.requestBankGeneration({ companyId: 'c-2', requestedBy: DEV });

  const all = await admin.listEvents({ companyId: 'c-1' });
  assert.ok(all.length > 3 && all.every((event) => event.companyId === 'c-1'));
  assert.ok(all[0].id > all[all.length - 1].id, 'el más reciente primero');
  const onlyReady = await admin.listEvents({ companyId: 'c-1', action: 'bank_ready' });
  assert.deepEqual(onlyReady.map((event) => event.action), ['bank_ready']);
  assert.equal((await admin.listEvents({ companyId: 'c-1', limit: 2 })).length, 2);
  assert.equal((await admin.listEvents({ companyId: 'c-1', limit: 99999 })).length, all.length);
  assert.equal((await admin.listEvents({ companyId: 'c-1', since: new Date(clock + 3600000).toISOString() })).length, 0);

  await assert.rejects(admin.listEvents({ action: 'inventada' }), { status: 400, code: 'INVALID_ACTION' });
  await assert.rejects(admin.listEvents({ since: 'ayer' }), { status: 400, code: 'INVALID_DATE' });
});

test('con la cola llena no se aceptan más pedidos', async () => {
  build({ bank: { maxPendingJobs: 2 } });
  await banks.requestBankGeneration({ companyId: 'c-1', positionKeys: ['auxiliar de bodega'], requestedBy: DEV }); // 2 trabajos
  await assert.rejects(banks.requestBankGeneration({ companyId: 'c-1', positionKeys: ['contador'], requestedBy: DEV }), { status: 429, code: 'QUEUE_FULL' });
  assert.equal(repo.state.banks.length, 1);
});

test('al reanudar la publicación automática se entrega lo retenido; al pausar o repetir el estado no, y un fallo no la impide', async () => {
  const resumedFor = [];
  const withHook = (onPublicationResumed) => createBankAdminService({ repo, audit, bankService: banks, getSkills: async () => [], now: () => clock, onPublicationResumed });
  const hooked = withHook(async (companyId) => { resumedFor.push(companyId); });

  await hooked.setAutoPublish({ companyId: 'c-1', enabled: false, reason: 'Revisar antes', actorId: DEV });
  assert.deepEqual(resumedFor, []);
  await hooked.setAutoPublish({ companyId: 'c-1', enabled: true, actorId: DEV });
  assert.deepEqual(resumedFor, ['c-1']);
  await hooked.setAutoPublish({ companyId: 'c-1', enabled: true, actorId: DEV });
  assert.deepEqual(resumedFor, ['c-1'], 'repetir el mismo estado no vuelve a entregar');

  const failing = withHook(async () => { throw new Error('boom'); });
  await failing.setAutoPublish({ companyId: 'c-1', enabled: false, reason: 'Otra vez', actorId: DEV });
  const result = await failing.setAutoPublish({ companyId: 'c-1', enabled: true, actorId: DEV });
  assert.equal(result.enabled, true);
});

test('con asignaciones conectadas, la vista general cuenta entregados y en espera por cargo y el detalle lista a quién se entregó', async () => {
  await generate(['auxiliar de bodega']);
  const bank = bankOf('auxiliar de bodega');
  const delivered = [{ examId: 'e1', personName: 'Ana', variantNo: 1, status: 'opened' }];
  const connected = createBankAdminService({
    repo, audit, bankService: banks, getSkills: async (ids) => SKILLS.filter((skill) => ids.includes(skill.id)), now: () => clock,
    assignments: {
      listAssignments: async (bankId) => (bankId === bank.id ? delivered : []),
      positionCounts: async () => new Map([['auxiliar de bodega', { assigned: 1, waiting: 1 }]]),
    },
  });
  const view = await connected.overview('c-1');
  assert.deepEqual(view.positions.map((position) => [position.name, position.delivered, position.waiting]), [['Auxiliar de Bodega', 1, 1], ['Contador', 0, 0]]);
  assert.deepEqual((await connected.getBankDetail(bank.id)).assignments, delivered);

  // Sin asignaciones conectadas todo sigue funcionando con ceros y lista vacía.
  assert.deepEqual((await admin.getBankDetail(bank.id)).assignments, []);
  assert.deepEqual((await admin.overview('c-1')).positions.map((position) => [position.delivered, position.waiting]), [[0, 0], [0, 0]]);
});
