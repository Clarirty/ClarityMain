import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationProcessor } from '../services/diagnostic/banks/generationWorker.js';
import { createBankService } from '../services/diagnostic/banks/bankService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';
import { isVerifyPrompt, judge, questionsFor, skillIdsIn } from './helpers/fakeGemini.js';

const company = { id: 'c-1', name: 'Distribuidora Andina', workos_organization_id: 'org_1' };
const SKILLS = [{ id: 'sk-1', skill: 'Orden operativo', description: 'd', categoryName: 'Operación' }];

let repo, service;
const gemini = async (prompt) => (isVerifyPrompt(prompt) ? judge(prompt) : JSON.stringify({ competencies: skillIdsIn(prompt).map((id) => ({ skill_id: id, questions: questionsFor(id, 't') })) }));

const build = (onBankReady) => {
  repo = createMemoryBankRepository({ now: () => Date.parse('2026-06-01T12:00:00Z'), companies: [company], employeeRecords: { 'c-1': [{ email: 'c@x.co', cargo: 'Contador' }] }, users: {} });
  const audit = createAuditRecorder(repo);
  service = createBankService({ repo, audit, buildBrief: buildCompanyBrief, loadCompanyContext: async () => null, listPositions: async () => [] });
  return createGenerationProcessor({
    repo, audit, random: () => 0, onBankReady,
    resolveSkillIds: async () => SKILLS.map((skill) => skill.id), getSkills: async (ids) => SKILLS.filter((skill) => ids.includes(skill.id)),
    executePrompt: async (prompt, options) => { options.meta.model = 'gemini-test'; return gemini(prompt); },
  });
};
const drain = async (processor) => { for (let i = 0; i < 20; i += 1) if (!(await processor.runOnce('w'))) break; };

beforeEach(() => mock.method(console, 'error', () => {}));
afterEach(() => mock.restoreAll());

test('al quedar listo el banco se avisa una sola vez con su empresa y cargo', async () => {
  const notified = [];
  const processor = build(async (bank) => { notified.push([bank.company_id, bank.position_key]); });
  await service.requestBankGeneration({ companyId: 'c-1', positionKeys: ['contador'], requestedBy: 'dev-1' });
  await drain(processor);
  assert.deepEqual(notified, [['c-1', 'contador']]);
});

test('si el aviso falla, el banco queda listo igual', async () => {
  const processor = build(async () => { throw new Error('boom'); });
  await service.requestBankGeneration({ companyId: 'c-1', positionKeys: ['contador'], requestedBy: 'dev-1' });
  await drain(processor);
  assert.equal(repo.state.banks.find((bank) => bank.position_key === 'contador').status, 'ready');
  assert.ok(repo.state.events.some((event) => event.action === 'bank_ready'));
});
