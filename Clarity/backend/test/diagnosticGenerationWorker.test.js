import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationProcessor, createWorkerLoop } from '../services/diagnostic/banks/generationWorker.js';
import { createBankService } from '../services/diagnostic/banks/bankService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { buildCompanyBrief } from '../services/diagnostic/companyBrief.js';
import { GeminiUnavailableError } from '../services/gemini/geminiClient.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';
import { isVerifyPrompt, judge, questionsFor, skillIdsIn } from './helpers/fakeGemini.js';

const company = { id: 'c-1', name: 'Distribuidora Andina', workos_organization_id: 'org_1' };
const context = {
  completedAt: '2026-01-01T00:00:00Z', answers: {},
  profile: { objectives: [{ text: 'Reducir errores de despacho', target: null, deadline: null }], gaps: ['Errores al registrar inventario'], team: {}, values: [], tools: ['SAP'] },
};
const SKILLS = [
  { id: 'sk-1', skill: 'Orden operativo', description: 'd', categoryName: 'Operación' },
  { id: 'sk-2', skill: 'Trabajo en equipo', description: 'd', categoryName: 'Personas' },
];
const skillById = new Map(SKILLS.map((skill) => [skill.id, skill]));

let clock, repo, audit, service, calls, verifyCalls, behavior, verifier, processor;

/** Gemini simulado: por defecto responde bien todas las competencias que aparecen en el prompt. */
const defaultGemini = async (prompt) => JSON.stringify({ competencies: skillIdsIn(prompt).map((id) => ({ skill_id: id, questions: questionsFor(id, `t${calls.length}`) })) });

const build = (overrides = {}) => {
  clock = Date.parse('2026-06-01T12:00:00Z');
  calls = [];
  verifyCalls = [];
  behavior = defaultGemini;
  verifier = judge;
  repo = createMemoryBankRepository({ now: () => clock, companies: [company], employeeRecords: { 'c-1': [
    { email: 'a@x.co', cargo: 'Auxiliar de Bodega' }, { email: 'b@x.co', cargo: 'Auxiliar de Bodega' }, { email: 'c@x.co', cargo: 'Contador' },
  ] }, users: {} });
  audit = createAuditRecorder(repo);
  service = createBankService({ repo, audit, buildBrief: buildCompanyBrief, loadCompanyContext: async () => context, listPositions: async () => [] });
  processor = createGenerationProcessor({
    repo, audit, now: () => clock, random: () => 0,
    resolveSkillIds: async () => SKILLS.map((skill) => skill.id),
    getSkills: async (ids) => ids.map((id) => skillById.get(id)),
    executePrompt: async (prompt, options) => {
      options.meta.model = 'gemini-test';
      if (isVerifyPrompt(prompt)) { verifyCalls.push(prompt); return verifier(prompt); }
      calls.push(prompt);
      return behavior(prompt);
    },
    ...overrides,
  });
};

beforeEach(() => { mock.method(console, 'error', () => {}); build(); });
afterEach(() => mock.restoreAll());

const request = (positionKeys) => service.requestBankGeneration({ companyId: 'c-1', positionKeys, requestedBy: 'dev-1' });
const bankOf = (key) => repo.state.banks.find((bank) => bank.position_key === key);
const jobsOf = (key) => repo.state.jobs.filter((job) => job.bank_id === bankOf(key).id).sort((a, b) => a.variant_no - b.variant_no);
const actions = () => repo.state.events.map((event) => event.action);
const drain = async () => { const results = []; for (let i = 0; i < 20; i += 1) { const result = await processor.runOnce('w'); if (!result) break; results.push(result); } return results; };

test('genera las 2 variantes de un cargo, las deja listas y el banco queda listo', async () => {
  await request(['auxiliar de bodega']);
  const results = await drain();

  assert.deepEqual(results, ['succeeded', 'succeeded']);
  const bank = bankOf('auxiliar de bodega');
  assert.equal(bank.status, 'ready');
  assert.deepEqual(bank.skill_ids, ['sk-1', 'sk-2']);
  const variants = repo.state.variants.filter((variant) => variant.bank_id === bank.id);
  assert.deepEqual(variants.map((variant) => variant.status), ['ready', 'ready']);
  for (const variant of variants) {
    const rows = repo.state.questions.filter((question) => question.variant_id === variant.id);
    assert.equal(rows.length, 6);
    assert.deepEqual(rows.map((row) => row.order_index).sort((a, b) => a - b), [0, 1, 2, 10, 11, 12]);
    assert.ok(rows.every((row) => row.options.length === 4 && row.correct_index >= 0 && row.correct_index < 4));
  }
});

test('el contexto de la empresa llega al prompt y la variante 2 recibe un enfoque distinto y las facetas de la 1, sin ver sus preguntas', async () => {
  await request(['auxiliar de bodega']);
  await drain();

  assert.equal(calls.length, 2);
  assert.match(calls[0], /Errores al registrar inventario/);
  assert.doesNotMatch(calls[0], /Distribuidora Andina/);
  const firstVariantQuestion = repo.state.questions.find((question) => question.skill_id === 'sk-1').question_text;
  assert.doesNotMatch(calls[0], /ENFOQUE OBLIGATORIO/, 'la variante 1 no tiene a qué oponerse');
  assert.match(calls[1], /ENFOQUE OBLIGATORIO DE ESTA VARIANTE: plantea situaciones con OTRA área/);
  assert.match(calls[1], /FACETAS YA USADAS EN OTRA VARIANTE \(elige facetas distintas\): faceta 0; faceta 1; faceta 2/);
  assert.ok(!calls[1].includes(firstVariantQuestion), 'copiar las preguntas anteriores es justo lo que el modelo hace si las ve');
});

test('si Gemini copia los escenarios de la variante 1, el banco se genera igual y las copias quedan marcadas', async () => {
  let first;
  behavior = async (prompt) => { first ??= await defaultGemini(prompt); return first; }; // siempre las mismas preguntas
  await request(['auxiliar de bodega']);
  await drain();

  assert.equal(bankOf('auxiliar de bodega').status, 'ready');
  const variantTwo = repo.state.variants.find((variant) => variant.variant_no === 2);
  const rows = repo.state.questions.filter((question) => question.variant_id === variantTwo.id);
  assert.equal(rows.length, 6);
  assert.ok(rows.every((row) => /^Control automático: .*repiten el escenario/.test(row.flag_reason)), 'las 6 quedan marcadas');
  assert.equal(repo.state.questions.filter((question) => question.flagged_at && question.variant_id !== variantTwo.id).length, 0, 'la variante 1 queda limpia');
});

test('la variante 2 espera a la 1: si se toma primero, no llama a Gemini y se reprograma', async () => {
  await request(['auxiliar de bodega']);
  const [first, second] = jobsOf('auxiliar de bodega');
  const lateJob = await repo.getJob(second.id);

  const outcome = await processor.processJob({ ...lateJob, status: 'running' });

  assert.equal(outcome, 'retrying');
  assert.equal(calls.length, 0);
  const stored = await repo.getJob(second.id);
  assert.equal(stored.status, 'retrying');
  assert.ok(Date.parse(stored.next_attempt_at) > clock);
  assert.equal(stored.attempts, 0, 'esperar no gasta intentos');
  assert.equal((await repo.getJob(first.id)).status, 'queued');
});

test('deja huella: eventos de cada paso y una fila por llamada con el hash del prompt, sin textos ni datos personales', async () => {
  await request(['contador']);
  await drain();

  assert.deepEqual(actions().filter((action) => action !== 'bank_generation_requested' && action !== 'context_snapshot_created'),
    ['job_started', 'gemini_call', 'gemini_call', 'variant_ready', 'bank_ready', 'job_succeeded']);
  assert.equal(repo.state.runs.length, 2, 'una llamada para generar y otra para verificar');
  const run = repo.state.runs.find((item) => item.prompt_version === 'exam-v3');
  const review = repo.state.runs.find((item) => item.prompt_version === 'verify-v1');
  assert.equal(review.prompt_version, 'verify-v1');
  assert.equal(review.outcome, 'ok');
  assert.equal(run.outcome, 'ok');
  assert.equal(run.model, 'gemini-test');
  assert.equal(run.prompt_version, 'exam-v3');
  assert.match(run.prompt_sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(run.skills_accepted, ['sk-1', 'sk-2']);
  const dump = JSON.stringify([repo.state.runs, repo.state.events]);
  assert.doesNotMatch(dump, /Escenario|Errores al registrar|a@x\.co/);
  const job = jobsOf('contador')[0];
  assert.equal(repo.state.events.find((event) => event.action === 'job_started').correlation_id, job.correlation_id);
});

test('sin cuota: pausa toda la cola, no gasta intentos y no vuelve a llamar a Gemini mientras dure la pausa', async () => {
  await request(['auxiliar de bodega', 'contador']);
  behavior = async () => { throw new GeminiUnavailableError({ quotaExhausted: true, retryAfterSeconds: 120, failures: [] }); };

  assert.equal(await processor.runOnce('w'), 'waiting_quota');
  const callsAfterQuota = calls.length;
  assert.equal(callsAfterQuota, 1);
  assert.ok(Date.parse(await repo.getQuotaPause('gemini')) >= clock + 120000);
  assert.equal(repo.state.jobs.filter((job) => job.attempts > 0).length, 0);

  // Los demás trabajos listos también esperan sin llamar a Gemini.
  const others = await drain();
  assert.ok(others.length > 0 && others.every((result) => result === 'waiting_quota'));
  assert.equal(calls.length, callsAfterQuota);
  assert.ok(actions().includes('quota_pause_started'));
  assert.ok(repo.state.runs.some((run) => run.outcome === 'quota'));
});

test('al renovarse la cuota la cola sigue sola y termina el trabajo', async () => {
  await request(['contador']);
  let failing = true;
  behavior = async (prompt) => { if (failing) throw new GeminiUnavailableError({ quotaExhausted: true, retryAfterSeconds: 60, failures: [] }); return defaultGemini(prompt); };
  assert.equal(await processor.runOnce('w'), 'waiting_quota');
  assert.equal(await processor.runOnce('w'), null, 'aún no toca');

  failing = false;
  clock += 200 * 1000;
  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(bankOf('contador').status, 'ready');
  assert.equal(await repo.getQuotaPause('gemini'), null);
  assert.ok(actions().includes('quota_pause_ended'));
});

test('guarda lo que salió bien y el reintento pide solo lo que falta', async () => {
  await request(['contador']);
  behavior = async (prompt) => {
    const ids = [...prompt.matchAll(/skill_id: (sk-\d)/g)].map((match) => match[1]);
    return JSON.stringify({ competencies: ids.map((id) => ({ skill_id: id, questions: id === 'sk-2' ? [] : questionsFor(id, 'ok') })) });
  };

  assert.equal(await processor.runOnce('w'), 'retrying');
  const variant = repo.state.variants[0];
  assert.deepEqual([...new Set(repo.state.questions.map((question) => question.skill_id))], ['sk-1']);
  assert.equal(variant.status, 'generating');
  const job = jobsOf('contador')[0];
  assert.equal(job.attempts, 1);
  assert.equal(job.error_code, 'generation_failed');
  assert.ok(repo.state.runs.some((run) => run.outcome === 'invalid' && run.reject_reasons?.['sk-2']));

  behavior = defaultGemini;
  calls.length = 0;
  clock += 10 * 60 * 1000;
  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0], /skill_id: sk-1/);
  assert.match(calls[0], /skill_id: sk-2/);
  assert.equal(repo.state.questions.length, 6);
  assert.equal(bankOf('contador').status, 'ready');
});

test('al agotar los intentos el trabajo, la variante y el banco quedan fallidos y se cancela lo pendiente', async () => {
  await request(['auxiliar de bodega']);
  behavior = async () => 'esto no es json';
  const [first, second] = jobsOf('auxiliar de bodega');

  let result;
  for (let i = 0; i < 6 && result !== 'failed'; i += 1) { result = await processor.runOnce('w'); clock += 24 * 3600 * 1000; }

  assert.equal(result, 'failed');
  assert.equal((await repo.getJob(first.id)).status, 'failed');
  assert.equal((await repo.getJob(first.id)).attempts, 5);
  assert.equal((await repo.getJob(second.id)).status, 'cancelled');
  assert.equal(bankOf('auxiliar de bodega').status, 'failed');
  assert.equal(repo.state.variants[0].status, 'failed');
  assert.deepEqual(actions().filter((action) => /_failed$/.test(action)), ['job_failed', 'variant_failed', 'bank_failed']);
});

test('si retiran el banco mientras se genera, se cancela y nada queda como listo', async () => {
  await request(['contador']);
  behavior = async (prompt) => { await service.retireBank({ bankId: bankOf('contador').id, retiredBy: 'dev-1', reason: 'Cargo mal escrito' }); return defaultGemini(prompt); };

  assert.equal(await processor.runOnce('w'), 'cancelled');
  assert.equal(bankOf('contador').status, 'retired');
  assert.notEqual(repo.state.variants[0]?.status, 'ready');
  assert.equal(jobsOf('contador')[0].error_code, 'bank_retired');
});

test('un trabajo de un banco ya retirado se cancela sin llamar a Gemini', async () => {
  await request(['contador']);
  await service.retireBank({ bankId: bankOf('contador').id, retiredBy: 'dev-1', reason: 'Se pidió por error' });
  const job = await repo.getJob(jobsOf('contador')[0].id);
  assert.equal(await processor.processJob({ ...job, status: 'running' }), 'cancelled');
  assert.equal(calls.length, 0);
});

test('un fallo inesperado no lanza: deja el trabajo en reintento con su código', async () => {
  await request(['contador']);
  const original = repo.listBankQuestions;
  repo.listBankQuestions = async () => { throw new Error('base caída'); };

  assert.equal(await processor.runOnce('w'), 'retrying');
  const job = jobsOf('contador')[0];
  assert.equal(job.error_code, 'unexpected');
  assert.equal(job.attempts, 1);
  repo.listBankQuestions = original;
});

test('si la huella no se puede escribir el banco igual se guarda y el trabajo queda marcado como trace_incomplete', async () => {
  await request(['contador']);
  repo.failNextEventInsert = 100;

  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(bankOf('contador').status, 'ready');
  assert.equal(repo.state.questions.length, 6);
  assert.equal(jobsOf('contador')[0].error_detail, 'trace_incomplete');
});

test('un trabajo que ya tiene su variante lista termina sin llamar a Gemini', async () => {
  await request(['contador']);
  await drain();
  const job = jobsOf('contador')[0];
  calls.length = 0;
  assert.equal(await processor.processJob({ ...job, status: 'running' }), 'succeeded');
  assert.equal(calls.length, 0);
});

test('cargo sin competencias: reintenta y termina fallando con su código, sin llamar a Gemini', async () => {
  build({ resolveSkillIds: async () => [] });
  await request(['contador']);
  let result;
  for (let i = 0; i < 6 && result !== 'failed'; i += 1) { result = await processor.runOnce('w'); clock += 24 * 3600 * 1000; }
  assert.equal(result, 'failed');
  assert.equal(calls.length, 0);
  assert.equal(jobsOf('contador')[0].error_code, 'no_skills');
});

test('el bucle toma trabajos hasta vaciar la cola y se detiene limpio', async () => {
  await request(['auxiliar de bodega', 'contador']);
  const loop = createWorkerLoop({ processor, concurrency: 2, pollMs: 5 });
  loop.start();
  loop.start(); // iniciar dos veces no duplica trabajadores
  // El reloj simulado avanza para que la espera de la variante 2 (20 s) se cumpla.
  const ticker = setInterval(() => { clock += 25 * 1000; }, 5);
  for (let i = 0; i < 400 && repo.state.banks.some((bank) => bank.status !== 'ready'); i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  clearInterval(ticker);
  await loop.stop();

  assert.equal(loop.running, false);
  assert.ok(repo.state.banks.every((bank) => bank.status === 'ready'));
  assert.equal(repo.state.jobs.filter((job) => job.status === 'succeeded').length, 3);
});

test('si la cola falla, el bucle espacia los intentos, avisa solo la primera vez y sigue vivo', async () => {
  let attempts = 0;
  const errors = [];
  const broken = { runOnce: async () => { attempts += 1; throw new Error('migración sin aplicar'); } };
  const loop = createWorkerLoop({ processor: broken, pollMs: 1, onError: (error) => errors.push(error.message) });
  loop.start();
  await new Promise((resolve) => setTimeout(resolve, 150));
  await loop.stop();

  assert.ok(attempts >= 2 && attempts < 20, `intentos: ${attempts}`); // sin espaciar serían ~150
  assert.deepEqual(errors, ['migración sin aplicar']);
});

test('lo que los controles de calidad no logran corregir queda marcado en el banco, que igual queda listo', async () => {
  verifier = (prompt) => judge(prompt, { wrongIds: ['sk-1:0'] }); // el revisor discute siempre la misma pregunta
  await request(['contador']);

  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(bankOf('contador').status, 'ready');
  assert.equal(repo.state.questions.length, 6);
  const flagged = repo.state.questions.filter((question) => question.flagged_at);
  assert.equal(flagged.length, 1, 'solo la pregunta discutida');
  assert.equal(flagged[0].order_index, 0);
  assert.match(flagged[0].flag_reason, /^Verificación automática: una segunda revisión eligió como mejor otra opción/);
  assert.equal(flagged[0].flagged_by, undefined, 'la marca es automática: no la puso ninguna persona');

  assert.equal(calls.length, 2, 'primer intento con todo y segundo solo con la competencia discutida');
  assert.doesNotMatch(calls[1], /skill_id: sk-2/);
  assert.equal(repo.state.runs.filter((run) => run.prompt_version === 'verify-v1').length, 2);
});

test('si la revisión independiente falla, el banco se genera igual y la llamada queda registrada', async () => {
  verifier = () => 'no es json';
  await request(['contador']);

  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(repo.state.questions.filter((question) => question.flagged_at).length, 0);
  const reviews = repo.state.runs.filter((run) => run.prompt_version === 'verify-v1');
  assert.deepEqual(reviews.map((run) => run.outcome), ['invalid']);
});

test('un banco de una empresa sin contexto se genera solo con el cargo: el prompt no lleva datos de la empresa', async () => {
  service = createBankService({ repo, audit, buildBrief: buildCompanyBrief, loadCompanyContext: async () => null, listPositions: async () => [] });
  await request(['contador']);
  assert.equal(bankOf('contador').context_snapshot_id, null);

  assert.equal(await processor.runOnce('w'), 'succeeded');
  assert.equal(bankOf('contador').status, 'ready');
  assert.equal(repo.state.questions.length, 6);
  assert.doesNotMatch(calls[0], /CONTEXTO DE LA EMPRESA|"empresa"/);
  assert.match(calls[0], /"cargo":"Contador"/);
  assert.ok(repo.state.runs.every((run) => run.context_hash === null), 'y la huella de contexto queda vacía');
});
