import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssignmentService } from '../services/diagnostic/assignment/assignmentService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { createBankService } from '../services/diagnostic/banks/bankService.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';
import { createMemoryDiagnosticRepository } from './helpers/memoryDiagnosticRepository.js';

const andina = { id: 'c-a', name: 'Andina', workos_organization_id: 'org_a' };
const person = (id, extra = {}) => ({ id, email: `${id}@a.co`, full_name: id, company_id: 'c-a', role: 'Usuario', status: 'active', cargo: 'Contador', cargo_status: 'confirmed', ...extra });

let banks, exams, requests, service, bankService;

const build = ({ users = [person('ana')], requestBank } = {}) => {
  banks = createMemoryBankRepository({ now: () => Date.parse('2026-06-01T12:00:00Z'), companies: [andina], users: { 'c-a': users } });
  exams = createMemoryDiagnosticRepository();
  const audit = createAuditRecorder(banks);
  bankService = createBankService({ repo: banks, audit, buildBrief: buildCompanyBrief, loadCompanyContext: async () => null, listPositions: async () => [] });
  requests = [];
  service = createAssignmentService({
    bankRepo: banks, examRepo: exams, audit,
    requestBank: requestBank ?? (async ({ companyId, positionKey }) => { requests.push({ companyId, positionKey }); return bankService.requestBankGeneration({ companyId, positionKeys: [positionKey], requestedVia: 'new_position' }); }),
  });
};
beforeEach(() => { mock.restoreAll(); mock.method(console, 'error', () => {}); build(); });

test('un cargo sin ningún banco se pide generar al entregar: queda «generating» con origen new_position y la persona espera', async () => {
  const result = await service.assignExam('ana', { reason: 'cargo_confirmed' });
  assert.equal(result.action, 'preparing');
  assert.deepEqual(requests, [{ companyId: 'c-a', positionKey: 'contador' }]);
  const [bank] = banks.state.banks;
  assert.deepEqual([bank.position_key, bank.status, bank.requested_via, bank.created_by], ['contador', 'generating', 'new_position', null]);
  assert.equal(banks.state.jobs.length, 1, 'una persona = una variante');
  assert.ok(banks.state.events.some((event) => event.action === 'bank_generation_requested' && event.actor_type === 'system'));
});

test('consultar otra vez no duplica el banco ni los trabajos (ya está generándose)', async () => {
  await service.assignExam('ana');
  await service.assignExam('ana');
  await service.assignExam('ana');
  assert.equal(banks.state.banks.length, 1);
  assert.equal(banks.state.jobs.length, 1);
  assert.equal(requests.length, 1, 'ni siquiera se vuelve a pedir: ya existe un banco del cargo');
});

test('un banco fallido o retirado a propósito NO se vuelve a pedir solo: lo decide Developer', async () => {
  const failed = await banks.insertBank({ company_id: 'c-a', position_key: 'contador', position_name: 'Contador', status: 'failed', variants_expected: 1, requested_via: 'bulk_button' });
  assert.equal((await service.assignExam('ana')).action, 'preparing');
  await banks.updateBank(failed.id, { status: 'retired' });
  assert.equal((await service.assignExam('ana')).action, 'preparing');
  assert.equal(requests.length, 0);
  assert.equal(banks.state.banks.length, 1);
});

test('con la publicación pausada, quien no es elegible o quien ya tiene examen no se pide ningún banco', async () => {
  await banks.upsertCompanySettings({ company_id: 'c-a', auto_publish: false });
  assert.equal((await service.assignExam('ana')).action, 'held');
  build({ users: [person('pedro', { cargo_status: 'pending' }), person('sin', { cargo: null })] });
  assert.equal((await service.assignExam('pedro')).action, 'not_eligible');
  assert.equal((await service.assignExam('sin')).action, 'not_eligible');
  assert.equal(requests.length, 0);
});

test('si pedir el banco falla (cola llena), la persona sigue «preparando» y se reintenta en la siguiente consulta', async () => {
  let attempts = 0;
  build({ requestBank: async () => { attempts += 1; if (attempts === 1) throw Object.assign(new Error('cola llena'), { code: 'QUEUE_FULL' }); } });
  assert.equal((await service.assignExam('ana')).action, 'preparing');
  assert.equal((await service.assignExam('ana')).action, 'preparing');
  assert.equal(attempts, 2, 'como no se creó ningún banco, vuelve a intentarlo');
});

test('assignWaiting pide el banco una sola vez aunque haya varias personas esperando el mismo cargo nuevo', async () => {
  build({ users: [person('ana'), person('luis'), person('rosa')] });
  await service.assignWaiting({ companyId: 'c-a' });
  assert.equal(banks.state.banks.length, 1);
  assert.equal(banks.state.banks[0].variants_expected, 2, 'con 2 o más personas, dos variantes');
});

test('sin requestBank conectado la entrega sigue funcionando como antes', async () => {
  const bare = createAssignmentService({ bankRepo: banks, examRepo: exams, audit: createAuditRecorder(banks) });
  assert.equal((await bare.assignExam('ana')).action, 'preparing');
  assert.equal(banks.state.banks.length, 0);
});
