import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBankService } from '../services/diagnostic/banks/bankService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { createSupabaseBankRepository } from '../services/diagnostic/banks/bankRepository.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';

const andina = { id: 'c-andina', name: 'Distribuidora Andina', workos_organization_id: 'org_andina' };
const textiles = { id: 'c-textiles', name: 'Textiles del Valle', workos_organization_id: 'org_textiles' };

const goodContext = {
  completedAt: '2026-01-01T00:00:00Z', answers: {},
  profile: { objectives: [{ text: 'Reducir errores de despacho', target: '30 %', deadline: null }], gaps: ['Errores al registrar inventario'], team: {}, values: [], tools: ['SAP', 'Zoho CRM'] },
};
const contexts = {};

let repo, audit, service;
const build = (options = {}) => {
  repo = createMemoryBankRepository({
    companies: [andina, textiles],
    employeeRecords: {
      'c-andina': [
        { email: 'ana@a.co', cargo: 'Auxiliar de Bodega' }, { email: 'luis@a.co', cargo: 'auxiliar  de bodega ' }, { email: 'rosa@a.co', cargo: 'Auxiliar de bodega' },
        { email: 'pedro@a.co', cargo: 'Contador' }, { email: 'sin@a.co', cargo: '   ' }, { email: 'vendedor@a.co', cargo: 'Vendedor' }, { email: 'vendedora@a.co', cargo: 'Vendedor' },
      ],
      'c-textiles': [{ email: 'tex@t.co', cargo: 'Auxiliar de bodega' }],
    },
    users: {
      'c-andina': [
        { id: 'u1', email: 'ANA@a.co', cargo: 'Auxiliar de Bodega', status: 'active', role: 'Usuario' },
        { id: 'u2', email: 'baja@a.co', cargo: 'Contador', status: 'inactive', role: 'Usuario' },
        { id: 'u3', email: 'dev@a.co', cargo: 'Desarrollador', status: 'active', role: 'Developer' },
        { id: 'u4', email: 'nuevo@a.co', cargo: 'Jefe de logística', status: 'active', role: 'Admin' },
      ],
    },
    ...options.repo,
  });
  audit = createAuditRecorder(repo);
  service = createBankService({
    repo, audit, buildBrief: buildCompanyBrief,
    loadCompanyContext: async (org) => contexts[org] ?? null,
    listPositions: async () => [{ name: 'Auxiliar de Bodega' }],
    ...options.deps,
  });
};

beforeEach(() => {
  for (const key of Object.keys(contexts)) delete contexts[key];
  contexts.org_andina = goodContext;
  build();
});

const actions = () => repo.state.events.map((event) => event.action);
const byKey = (result, key) => result.results.find((item) => item.positionKey === key);

test('el repositorio en memoria tiene los mismos métodos que el de Supabase (la interfaz no se separa)', () => {
  const real = Object.keys(createSupabaseBankRepository({ db: {}, authDb: () => ({}) })).sort();
  const memory = Object.keys(repo).filter((name) => typeof repo[name] === 'function' && name !== 'state').sort();
  assert.deepEqual(memory, real);
});

test('la planta junta las escrituras de un cargo, cuenta a cada persona una vez y deja fuera a quien no cuenta', async () => {
  const roster = await service.rosterOf(andina);
  assert.deepEqual(roster, [
    { positionKey: 'auxiliar de bodega', name: 'Auxiliar de Bodega', people: 3 },
    { positionKey: 'vendedor', name: 'Vendedor', people: 2 },
    { positionKey: 'contador', name: 'Contador', people: 1 },
    { positionKey: 'jefe de logistica', name: 'Jefe de logística', people: 1 },
  ]);
});

test('resumir la planta devuelve el estado de cada cargo y el tipo de contexto, sin el texto del contexto', async () => {
  const summary = await service.summarizeRoster('c-andina');
  assert.deepEqual(summary.company, { id: 'c-andina', name: 'Distribuidora Andina' });
  assert.deepEqual(summary.context, { used: true, reason: null, source: 'profile' });
  assert.ok(summary.positions.every((position) => position.state === 'none' && position.bank === null));
  assert.doesNotMatch(JSON.stringify(summary), /Zoho|despacho/);
  await assert.rejects(service.summarizeRoster('no-existe'), { status: 404 });
});

test('pedir los bancos crea uno por cargo con 2 variantes (1 si hay una sola persona) y sus trabajos', async () => {
  const result = await service.requestBankGeneration({ companyId: 'c-andina', requestedBy: 'dev-1' });

  assert.equal(result.results.length, 4);
  assert.ok(result.results.every((item) => item.action === 'enqueued'));
  const variantsOf = (key) => repo.state.banks.find((bank) => bank.position_key === key).variants_expected;
  assert.deepEqual(['auxiliar de bodega', 'vendedor', 'contador', 'jefe de logistica'].map(variantsOf), [2, 2, 1, 1]);

  assert.equal(repo.state.jobs.length, 6);
  assert.ok(repo.state.jobs.every((job) => job.status === 'queued' && job.priority === 1 && job.correlation_id === result.correlationId && job.requested_by === 'dev-1'));
  assert.equal(new Set(repo.state.jobs.map((job) => job.dedupe_key)).size, 6);
  assert.equal(repo.state.snapshots.length, 1);
  assert.equal(repo.state.banks[0].created_by, 'dev-1');
});

test('el registro de eventos dice quién pidió qué, con el mismo identificador de flujo', async () => {
  const result = await service.requestBankGeneration({ companyId: 'c-andina', requestedBy: 'dev-1' });
  assert.equal(actions().filter((action) => action === 'context_snapshot_created').length, 1);
  assert.equal(actions().filter((action) => action === 'bank_generation_requested').length, 4);
  assert.ok(repo.state.events.every((event) => event.correlation_id === result.correlationId && event.actor_type === 'developer' && event.actor_id === 'dev-1'));
  const requested = repo.state.events.find((event) => event.action === 'bank_generation_requested');
  assert.equal(requested.details.with_context, true);
  assert.equal(requested.details.context_hash.length, 64);
  assert.doesNotMatch(JSON.stringify(repo.state.events), /Zoho|SAP|despacho/);
});

test('pedir lo mismo otra vez no duplica nada', async () => {
  await service.requestBankGeneration({ companyId: 'c-andina' });
  const again = await service.requestBankGeneration({ companyId: 'c-andina' });
  assert.ok(again.results.every((item) => item.action === 'already_generating'));
  assert.equal(repo.state.banks.length, 4);
  assert.equal(repo.state.jobs.length, 6);
  assert.equal(repo.state.snapshots.length, 1);
  assert.equal(actions().filter((action) => action === 'bank_generation_requested').length, 4);
});

test('con el banco listo se informa "ya está listo"; si el contexto cambió, se conserva y se avisa', async () => {
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  const bank = repo.state.banks[0];
  await repo.updateBank(bank.id, { status: 'ready' });
  assert.equal(byKey(await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] }), 'contador').action, 'already_ready');

  contexts.org_andina = { ...goodContext, profile: { ...goodContext.profile, tools: ['SAP'] } };
  const changed = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  assert.equal(byKey(changed, 'contador').action, 'stale_context_kept');
  assert.equal(repo.state.banks.length, 1);
  assert.equal(repo.state.snapshots.length, 2);
});

test('se pueden pedir solo algunos cargos (aunque los escriban distinto); uno que no está en la planta se avisa', async () => {
  const result = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['  CONTADOR ', 'Astronauta'] });
  assert.equal(byKey(result, 'contador').action, 'enqueued');
  assert.equal(byKey(result, 'astronauta').action, 'not_in_roster');
  assert.equal(repo.state.banks.length, 1);
});

test('sin contexto suficiente el banco de la empresa se genera igual, solo con el cargo (sin contexto guardado)', async () => {
  contexts.org_andina = null;
  const first = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['auxiliar de bodega'] });
  assert.equal(byKey(first, 'auxiliar de bodega').action, 'enqueued');
  assert.deepEqual(first.context, { used: false, reason: 'no_context', source: 'none' });
  assert.equal(repo.state.snapshots.length, 0);
  const bank = repo.state.banks[0];
  assert.equal(bank.company_id, 'c-andina', 'es de la empresa, no de nadie');
  assert.equal(bank.context_snapshot_id, null);
  assert.equal(bank.variants_expected, 2);
  assert.ok(repo.state.jobs.every((job) => job.company_id === 'c-andina'));
  const requested = repo.state.events.find((event) => event.action === 'bank_generation_requested');
  assert.deepEqual([requested.details.with_context, requested.details.context_hash], [false, null]);

  const summary = await service.summarizeRoster('c-andina');
  assert.equal(summary.positions.find((position) => position.positionKey === 'auxiliar de bodega').bank.usesContext, false);
});

test('otra empresa con el mismo cargo y sin contexto tiene su propio banco: no se comparte', async () => {
  contexts.org_andina = null;
  contexts.org_textiles = null;
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['auxiliar de bodega'] });
  const second = await service.requestBankGeneration({ companyId: 'c-textiles' });
  assert.equal(byKey(second, 'auxiliar de bodega').action, 'enqueued');
  assert.deepEqual(repo.state.banks.map((bank) => bank.company_id).sort(), ['c-andina', 'c-textiles']);
});

test('un banco ya listo que se generó con otro contexto (o sin él) no se cambia solo: se avisa para que Developer decida', async () => {
  contexts.org_andina = null;
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  await repo.updateBank(repo.state.banks[0].id, { status: 'ready' });

  const same = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  assert.equal(byKey(same, 'contador').action, 'already_ready', 'igual que cuando se generó: sin novedad');

  contexts.org_andina = goodContext; // la empresa completó su información después
  const changed = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  assert.equal(byKey(changed, 'contador').action, 'stale_context_kept');
  assert.equal(repo.state.banks.length, 1);
});

test('un banco de una empresa nunca se confunde con el de otra', async () => {
  contexts.org_textiles = { ...goodContext, profile: { ...goodContext.profile, tools: ['Sistema propio'] } };
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['auxiliar de bodega'] });
  const other = await service.requestBankGeneration({ companyId: 'c-textiles' });
  assert.equal(byKey(other, 'auxiliar de bodega').action, 'enqueued');
  const banks = repo.state.banks.filter((bank) => bank.position_key === 'auxiliar de bodega');
  assert.deepEqual(banks.map((bank) => bank.company_id).sort(), ['c-andina', 'c-textiles']);
  assert.notEqual(banks[0].context_snapshot_id, banks[1].context_snapshot_id);

  const summary = await service.summarizeRoster('c-textiles');
  assert.equal(summary.positions.length, 1);
  assert.equal(summary.positions[0].bank.id, banks.find((bank) => bank.company_id === 'c-textiles').id);
});

test('si otra petición crea el banco justo antes, no es un error: ya está en marcha', async () => {
  const originalFind = repo.findActiveBank;
  let first = true;
  repo.findActiveBank = async (query) => {
    if (first) { first = false; await repo.insertBank({ company_id: 'c-andina', position_key: 'contador', position_name: 'Contador', context_snapshot_id: (await repo.insertSnapshot({ company_id: 'c-andina', context_hash: 'f'.repeat(64), source: 'profile', brief: {} })).row.id, variants_expected: 1, requested_via: 'bulk_button' }); return null; }
    return originalFind(query);
  };
  const result = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  assert.equal(byKey(result, 'contador').action, 'already_generating');
  assert.equal(repo.state.banks.length, 1);
});

test('una empresa que no existe responde 404 y un origen inválido 400', async () => {
  await assert.rejects(service.requestBankGeneration({ companyId: 'x' }), { status: 404 });
  await assert.rejects(service.requestBankGeneration({ companyId: 'c-andina', requestedVia: 'inventado' }), { status: 400 });
});

test('retirar un banco cancela lo pendiente, lo deja registrado y permite volver a pedirlo', async () => {
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['auxiliar de bodega'] });
  const bank = repo.state.banks[0];
  const running = repo.state.jobs[0];
  await repo.updateJob(running.id, { status: 'running' });

  const result = await service.retireBank({ bankId: bank.id, retiredBy: 'dev-1', reason: 'Una pregunta mal planteada' });
  assert.equal(result.jobsCancelled, 1);
  assert.equal(repo.state.banks[0].status, 'retired');
  assert.equal(repo.state.banks[0].retired_by, 'dev-1');
  assert.deepEqual(repo.state.jobs.map((job) => job.status).sort(), ['cancelled', 'running']);
  const event = repo.state.events.at(-1);
  assert.deepEqual([event.action, event.actor_type, event.details.jobs_cancelled, event.details.previous_status], ['bank_retired', 'developer', 1, 'generating']);

  const again = await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['auxiliar de bodega'] });
  assert.equal(byKey(again, 'auxiliar de bodega').action, 'enqueued');
  assert.equal(repo.state.banks.length, 2);
});

test('retirar exige un motivo sin correos y un banco que exista y no esté ya retirado, sin cambiar nada si falla', async () => {
  await service.requestBankGeneration({ companyId: 'c-andina', positionKeys: ['contador'] });
  const bank = repo.state.banks[0];
  for (const reason of ['', 'ab', 'x'.repeat(201), 'escribe a jefe@empresa.co']) {
    await assert.rejects(service.retireBank({ bankId: bank.id, retiredBy: 'dev-1', reason }), { status: 400 });
  }
  await assert.rejects(service.retireBank({ bankId: 'nope', retiredBy: 'dev-1', reason: 'motivo válido' }), { status: 404 });
  assert.equal(repo.state.banks[0].status, 'generating');
  assert.equal(repo.state.jobs.filter((job) => job.status === 'cancelled').length, 0);

  await service.retireBank({ bankId: bank.id, retiredBy: 'dev-1', reason: 'motivo válido' });
  await assert.rejects(service.retireBank({ bankId: bank.id, retiredBy: 'dev-1', reason: 'otra vez' }), { status: 409 });
});
