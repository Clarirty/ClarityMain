import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssignmentService } from '../services/diagnostic/assignment/assignmentService.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { createSupabaseDiagnosticRepository } from '../services/diagnostic/diagnosticRepository.js';
import { createMemoryBankRepository } from './helpers/memoryBankRepository.js';
import { createMemoryDiagnosticRepository } from './helpers/memoryDiagnosticRepository.js';

const andina = { id: 'c-a', name: 'Andina', workos_organization_id: 'org_a' };
const textiles = { id: 'c-t', name: 'Textiles', workos_organization_id: 'org_t' };
const person = (id, extra = {}) => ({ id, email: `${id}@a.co`, full_name: `Persona ${id}`, company_id: 'c-a', role: 'Usuario', status: 'active', cargo: 'Contador', cargo_status: 'confirmed', ...extra });

let banks, exams, audit, service, clock;

const build = ({ users, adminsTrain = false } = {}) => {
  clock = Date.parse('2026-06-01T12:00:00Z');
  const everyone = users ?? [person('ana'), person('luis', { cargo: ' contador ' }), person('rosa', { cargo: 'Vendedor' }), person('pedro', { cargo_status: 'pending' })];
  banks = createMemoryBankRepository({ now: () => clock, companies: [{ ...andina, admins_train: adminsTrain }, textiles], users: { 'c-a': everyone.filter((user) => user.company_id === 'c-a'), 'c-t': everyone.filter((user) => user.company_id === 'c-t'), sin_empresa: everyone.filter((user) => !user.company_id) } });
  for (const user of everyone) banks.state.userNames[user.id] = user.full_name;
  exams = createMemoryDiagnosticRepository();
  audit = createAuditRecorder(banks);
  service = createAssignmentService({ bankRepo: banks, examRepo: exams, audit, now: () => clock });
};
beforeEach(() => { mock.restoreAll(); build(); });

/** Un banco listo con `variants` variantes de 6 preguntas (2 competencias × 3) y, opcionalmente, con contexto. */
async function readyBank({ companyId = 'c-a', key = 'contador', name = 'Contador', variants = 2, withContext = false } = {}) {
  let snapshotId = null;
  if (withContext) snapshotId = (await banks.insertSnapshot({ company_id: companyId, context_hash: 'a'.repeat(64), source: 'profile', brief: {} })).row.id;
  const bank = await banks.insertBank({ company_id: companyId, position_key: key, position_name: name, status: 'ready', variants_expected: variants, context_snapshot_id: snapshotId, requested_via: 'bulk_button' });
  for (let number = 1; number <= variants; number += 1) {
    const variant = await banks.ensureVariant(bank.id, number);
    await banks.updateVariant(variant.id, { status: 'ready' });
    await banks.insertBankQuestions(Array.from({ length: 6 }, (_unused, index) => ({
      variant_id: variant.id, skill_id: `sk-${index % 2}`, order_index: index, question_text: `${name} v${number} pregunta ${index}`,
      options: [`A${number}${index}`, `B${number}${index}`, `C${number}${index}`, `D${number}${index}`], correct_index: index % 4, rationale: 'porque sí', facet: 'f', difficulty: 'basica',
    })));
  }
  return bank;
}

const setCargo = (userId, cargo) => { Object.values(banks.usersByCompany).flat().find((user) => user.id === userId).cargo = cargo; };
const examsOf = (userId) => exams.state.exams.filter((exam) => exam.user_id === userId);
const actions = () => banks.state.events.map((event) => event.action);

test('el repositorio de exámenes en memoria sigue teniendo los mismos métodos que el de Supabase', () => {
  const real = Object.keys(createSupabaseDiagnosticRepository({})).sort();
  const memory = Object.keys(exams).filter((name) => typeof exams[name] === 'function').sort();
  assert.deepEqual(memory, real);
});

test('al confirmar el cargo se entrega un examen aprobado, de una variante del banco de su empresa y cargo, con su origen registrado', async () => {
  const bank = await readyBank({ withContext: true });
  const result = await service.assignExam('ana');

  assert.deepEqual([result.action, result.bankId, result.variantNo], ['assigned', bank.id, 1]);
  const [exam] = examsOf('ana');
  assert.deepEqual([exam.status, exam.version, exam.source, exam.job_title, exam.created_by], ['approved', 1, 'auto_company', 'Contador', null]);
  assert.equal(exam.bank_variant_id, (await banks.getVariant(bank.id, 1)).id);
  assert.ok(exam.shuffle_seed && exam.assigned_at && exam.approved_at);
  assert.equal(exam.context_hash, 'a'.repeat(64), 'queda con qué contexto se generó');
  const questions = exams.state.questions.filter((question) => question.exam_id === exam.id);
  assert.equal(questions.length, 6);
  assert.ok(questions.every((question) => question.bank_question_id), 'cada pregunta sabe de cuál del banco salió');
});

test('un banco generado sin contexto entrega el examen con la huella de contexto vacía', async () => {
  await readyBank({ withContext: false });
  await service.assignExam('ana');
  assert.equal(examsOf('ana')[0].context_hash, null);
});

test('la respuesta correcta de cada pregunta es la misma que en el banco aunque se haya mezclado', async () => {
  const bank = await readyBank();
  await service.assignExam('ana');
  const [exam] = examsOf('ana');
  const variant = await banks.getVariant(bank.id, 1);
  const original = new Map((await banks.listBankQuestions([variant.id])).map((question) => [question.id, question]));
  for (const question of exams.state.questions.filter((row) => row.exam_id === exam.id)) {
    const source = original.get(question.bank_question_id);
    assert.equal(question.options[question.correct_index], source.options[source.correct_index]);
    assert.deepEqual([...question.options].sort(), [...source.options].sort());
  }
});

test('es idempotente: pedirlo otra vez no crea otro examen, ni siquiera si dos peticiones llegan a la vez', async () => {
  await readyBank();
  assert.equal((await service.assignExam('ana')).action, 'assigned');
  assert.equal((await service.assignExam('ana')).action, 'already_has_exam');
  assert.equal(examsOf('ana').length, 1);

  const [first, second] = await Promise.all([service.assignExam('luis'), service.assignExam('luis')]);
  assert.deepEqual([first.action, second.action].sort(), ['already_has_exam', 'assigned']);
  assert.equal(examsOf('luis').length, 1);
});

test('reparte las variantes de forma pareja y dos personas del mismo cargo reciben las mismas preguntas en distinto orden', async () => {
  await readyBank();
  build({ users: ['p1', 'p2', 'p3', 'p4'].map((id) => person(id)) });
  await readyBank();
  for (const id of ['p1', 'p2', 'p3', 'p4']) await service.assignExam(id);

  const perVariant = new Map();
  for (const exam of exams.state.exams) perVariant.set(exam.bank_variant_id, (perVariant.get(exam.bank_variant_id) ?? 0) + 1);
  assert.deepEqual([...perVariant.values()].sort(), [2, 2]);

  const sameVariant = exams.state.exams.filter((exam) => exam.bank_variant_id === exams.state.exams[0].bank_variant_id);
  const orderOf = (exam) => exams.state.questions.filter((question) => question.exam_id === exam.id).sort((a, b) => a.order_index - b.order_index).map((question) => question.bank_question_id);
  assert.deepEqual([...orderOf(sameVariant[0])].sort(), [...orderOf(sameVariant[1])].sort(), 'mismas preguntas');
  assert.notDeepEqual(orderOf(sameVariant[0]), orderOf(sameVariant[1]), 'en distinto orden');
});

test('quien no corresponde no recibe examen y se sabe por qué', async () => {
  build({ users: [person('pedro', { cargo_status: 'pending' }), person('dev', { role: 'Developer' }), person('baja', { status: 'inactive' }), person('jefe', { role: 'Admin' }), person('sinempresa', { company_id: null })] });
  await readyBank();
  assert.deepEqual(await service.assignExam('pedro'), { action: 'not_eligible', reason: 'cargo_not_confirmed' });
  assert.deepEqual(await service.assignExam('dev'), { action: 'not_eligible', reason: 'role_not_allowed' });
  assert.deepEqual(await service.assignExam('baja'), { action: 'not_eligible', reason: 'inactive' });
  assert.deepEqual(await service.assignExam('jefe'), { action: 'not_eligible', reason: 'admin_not_training' });
  assert.deepEqual(await service.assignExam('sinempresa'), { action: 'not_eligible', reason: 'no_company' });
  assert.deepEqual(await service.assignExam('no-existe'), { action: 'not_eligible', reason: 'no_user' });
  assert.equal(exams.state.exams.length, 0);
});

test('un administrador recibe examen cuando su empresa habilitó que se capaciten', async () => {
  build({ users: [person('jefe', { role: 'Admin' })], adminsTrain: true });
  await readyBank();
  assert.equal((await service.assignExam('jefe')).action, 'assigned');
});

test('sin banco listo la persona queda esperando (no se bloquea nada): sin banco, generando, sin variantes listas o retirado', async () => {
  assert.equal((await service.assignExam('ana')).action, 'preparing');

  const generating = await banks.insertBank({ company_id: 'c-a', position_key: 'contador', position_name: 'Contador', status: 'generating', variants_expected: 2, requested_via: 'bulk_button' });
  assert.deepEqual(await service.assignExam('ana'), { action: 'preparing', positionKey: 'contador', bankStatus: 'generating' });

  await banks.updateBank(generating.id, { status: 'ready' }); // listo, pero ninguna variante terminada
  assert.equal((await service.assignExam('ana')).action, 'preparing');

  await banks.updateBank(generating.id, { status: 'retired' });
  assert.equal((await service.assignExam('ana')).action, 'preparing');
  assert.equal(exams.state.exams.length, 0);
});

test('un banco de otra empresa nunca se usa', async () => {
  await readyBank({ companyId: 'c-t' });
  assert.equal((await service.assignExam('ana')).action, 'preparing');
});

test('con la publicación automática pausada no se entrega nada; al reanudarla, se entrega a quienes esperaban', async () => {
  await readyBank();
  await banks.upsertCompanySettings({ company_id: 'c-a', auto_publish: false });
  assert.equal((await service.assignExam('ana')).action, 'held');
  assert.deepEqual(await service.assignWaiting({ companyId: 'c-a' }), { assigned: 0, preparing: 0, held: true });
  assert.equal(exams.state.exams.length, 0);

  await banks.upsertCompanySettings({ company_id: 'c-a', auto_publish: true });
  const result = await service.assignWaiting({ companyId: 'c-a' });
  assert.deepEqual(result, { assigned: 2, preparing: 1, held: false }, 'Ana y Luis (Contador) reciben; Rosa (Vendedor) sigue esperando su banco');
});

test('cuando un banco queda listo, solo reciben quienes esperaban ese cargo y aún no tenían examen', async () => {
  await service.assignExam('ana'); // sin banco: queda esperando
  await readyBank();
  await exams.insertExam({ user_id: 'luis', job_title: 'Contador', status: 'approved', version: 1, approved_at: '2026-05-01T00:00:00Z' }); // Luis ya tenía uno (manual)

  const result = await service.assignWaiting({ companyId: 'c-a', positionKey: 'contador' });
  assert.deepEqual(result, { assigned: 1, preparing: 0, held: false });
  assert.equal(examsOf('ana').length, 1);
  assert.equal(examsOf('luis').length, 1, 'no se le suma otro');
  assert.equal(examsOf('rosa').length, 0, 'otro cargo');
  assert.equal(examsOf('pedro').length, 0, 'no confirmó su cargo');
});

test('cambio de cargo: sin examen se le entrega el del cargo nuevo', async () => {
  await readyBank({ key: 'vendedor', name: 'Vendedor' });
  assert.equal((await service.handleCargoChange('rosa')).action, 'assigned');
  assert.equal(examsOf('rosa')[0].job_title, 'Vendedor');
});

test('cambio de cargo: un examen automático sin responder de otro cargo se reemplaza por el del cargo nuevo, con su evento', async () => {
  await readyBank();
  await readyBank({ key: 'vendedor', name: 'Vendedor' });
  await service.assignExam('ana');
  const first = examsOf('ana')[0];

  setCargo('ana', 'Vendedor');
  const result = await service.handleCargoChange('ana');

  assert.deepEqual([result.action, result.replaced], ['assigned', true]);
  assert.equal(examsOf('ana').length, 1);
  assert.notEqual(examsOf('ana')[0].id, first.id);
  assert.equal(examsOf('ana')[0].job_title, 'Vendedor');
  assert.ok(!exams.state.questions.some((question) => question.exam_id === first.id), 'las preguntas del examen reemplazado se fueron con él');
  assert.deepEqual(actions().filter((action) => action.startsWith('exam_')), ['exam_assigned', 'exam_replaced', 'exam_assigned']);
});

test('cambio de cargo: un examen ya respondido o armado a mano no se toca y queda un aviso', async () => {
  await readyBank({ key: 'vendedor', name: 'Vendedor' });
  const answered = await exams.insertExam({ user_id: 'ana', job_title: 'Contador', status: 'completed', version: 1, approved_at: '2026-05-01T00:00:00Z', completed_at: '2026-05-02T00:00:00Z', source: 'auto_company' });
  const manual = await exams.insertExam({ user_id: 'luis', job_title: 'Contador', status: 'approved', version: 1, approved_at: '2026-05-01T00:00:00Z', source: 'manual' });
  for (const id of ['ana', 'luis']) setCargo(id, 'Vendedor');

  assert.equal((await service.handleCargoChange('ana')).action, 'kept');
  assert.equal((await service.handleCargoChange('luis')).action, 'kept');
  assert.deepEqual([examsOf('ana')[0].id, examsOf('luis')[0].id], [answered.id, manual.id]);
  const kept = banks.state.events.filter((event) => event.action === 'cargo_changed_exam_kept');
  assert.deepEqual(kept.map((event) => event.details.answered), [true, false]);
});

test('cambio de cargo: si el cargo no cambió no se hace nada', async () => {
  await readyBank();
  await service.assignExam('ana');
  assert.deepEqual(await service.handleCargoChange('ana'), { action: 'no_change' });
  assert.equal(examsOf('ana').length, 1);
});

test('cambio de cargo sin banco para el cargo nuevo: el examen anterior se retira y la persona espera hasta que haya banco', async () => {
  await readyBank();
  await service.assignExam('ana');
  setCargo('ana', 'Vendedor');
  assert.equal((await service.handleCargoChange('ana')).action, 'preparing');
  assert.equal(examsOf('ana').length, 0);

  await readyBank({ key: 'vendedor', name: 'Vendedor' });
  await service.assignWaiting({ companyId: 'c-a', positionKey: 'vendedor' });
  assert.equal(examsOf('ana')[0].job_title, 'Vendedor');
});

test('cuenta por cargo cuántas personas ya recibieron examen y cuántas esperan', async () => {
  await readyBank();
  await service.assignExam('ana');
  const counts = await service.positionCounts('c-a');
  assert.deepEqual(Object.fromEntries(counts), { contador: { assigned: 1, waiting: 1 }, vendedor: { assigned: 0, waiting: 1 } });
});

test('lista quién recibió qué: variante, si lo abrió y si lo respondió con qué resultado', async () => {
  const bank = await readyBank();
  await service.assignExam('ana');
  await service.assignExam('luis');
  const [ana, luis] = [examsOf('ana')[0], examsOf('luis')[0]];
  await exams.markFirstOpened(ana.id, '2026-06-02T10:00:00Z');
  await exams.updateExam(luis.id, { status: 'completed', completed_at: '2026-06-03T10:00:00Z', correct_count: 3, total_count: 4 });

  const rows = await service.listAssignments(bank.id);
  const byName = Object.fromEntries(rows.map((row) => [row.personName, row]));
  assert.deepEqual([byName['Persona ana'].status, byName['Persona ana'].firstOpenedAt], ['opened', '2026-06-02T10:00:00Z']);
  assert.deepEqual([byName['Persona luis'].status, byName['Persona luis'].percentage], ['completed', 75]);
  assert.deepEqual(await service.listAssignments('sin-banco'), []);
});

test('los eventos de la asignación no llevan nombres ni correos', async () => {
  await readyBank();
  await service.assignExam('ana');
  const event = banks.state.events.find((item) => item.action === 'exam_assigned');
  assert.deepEqual([event.actor_type, event.subject_type, event.company_id], ['system', 'exam', 'c-a']);
  assert.equal(event.details.reason, 'cargo_confirmed');
  assert.doesNotMatch(JSON.stringify(banks.state.events), /@a\.co|Persona/);
});

test('si falla el guardado de las preguntas no queda un examen vacío', async () => {
  await readyBank();
  exams.failQuestionInsert = true;
  await assert.rejects(service.assignExam('ana'), /fallo al insertar preguntas/);
  assert.equal(exams.state.exams.length, 0);
  exams.failQuestionInsert = false;
  assert.equal((await service.assignExam('ana')).action, 'assigned');
});

test('si no se puede escribir el evento, el examen igual queda entregado', async () => {
  mock.method(console, 'error', () => {});
  await readyBank();
  banks.failNextEventInsert = 5;
  assert.equal((await service.assignExam('ana')).action, 'assigned');
  assert.equal(examsOf('ana').length, 1);
});

test('quien ya tiene un examen, de la versión que sea, no recibe otro', async () => {
  await readyBank();
  await exams.insertExam({ user_id: 'ana', job_title: 'Contador', status: 'completed', version: 2, approved_at: '2026-05-01T00:00:00Z', completed_at: '2026-05-02T00:00:00Z' });
  assert.deepEqual(await service.assignExam('ana'), { action: 'already_has_exam' });
  assert.equal(examsOf('ana').length, 1);
});
