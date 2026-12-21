import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDiagnosticExamService } from '../services/diagnostic/diagnosticExamService.js';
import { createMemoryDiagnosticRepository } from './helpers/memoryDiagnosticRepository.js';

const ana = randomUUID(), luis = randomUUID(), comm = randomUUID(), analysis = randomUUID();
const skills = [
  { id: comm, skill: 'Comunicación efectiva', description: 'd', categoryName: 'Blandas', subcategoryName: 'x' },
  { id: analysis, skill: 'Análisis de datos', description: 'd', categoryName: 'Técnicas', subcategoryName: 'x' },
];

let repo, service;
const rejection = promise => promise.then(() => assert.fail('debía rechazar'), error => error);

async function seedExam(userId, version, { status = 'approved', completed_at = null } = {}) {
  const exam = await repo.insertExam({ user_id: userId, job_title: 'Analista', status, version });
  await repo.insertQuestions([
    { exam_id: exam.id, skill_id: comm, order_index: 1, question_text: 'P1', options: ['a', 'b', 'c', 'd'], correct_index: 1, rationale: 'R1 secreta' },
    { exam_id: exam.id, skill_id: comm, order_index: 2, question_text: 'P2', options: ['a', 'b', 'c', 'd'], correct_index: 2, rationale: 'R2 secreta' },
    { exam_id: exam.id, skill_id: analysis, order_index: 3, question_text: 'P3', options: ['a', 'b', 'c', 'd'], correct_index: 0, rationale: 'R3 secreta' },
  ]);
  if (completed_at) await repo.updateExam(exam.id, { completed_at });
  return exam;
}
const answersFor = async (examId, picks) => (await repo.listQuestions([examId])).map((row, i) => ({ question_id: row.id, answer_index: picks[i] }));

beforeEach(() => {
  repo = createMemoryDiagnosticRepository({ users: [], skills });
  service = createDiagnosticExamService(repo);
});

test('pending devuelve el examen vigente sin correct_index, rationale ni nombre de competencia', async () => {
  const exam = await seedExam(ana, 1);
  const pending = await service.getPendingExam(ana);
  assert.equal(pending.id, exam.id);
  assert.equal(pending.questions.length, 3);
  assert.deepEqual(Object.keys(pending.questions[0]).sort(), ['id', 'options', 'question']);
  assert.doesNotMatch(JSON.stringify(pending), /secreta|correct_index|Comunicación/);
});

test('pending devuelve null si no hay examen o si la versión vigente ya fue respondida', async () => {
  assert.equal(await service.getPendingExam(ana), null);
  await seedExam(ana, 1, { status: 'completed', completed_at: '2026-09-01T00:00:00Z' });
  assert.equal(await service.getPendingExam(ana), null);
});

test('pending ofrece solo la versión más reciente cuando hay una anterior sin responder', async () => {
  await seedExam(ana, 1);
  const latest = await seedExam(ana, 2);
  assert.equal((await service.getPendingExam(ana)).id, latest.id);
});

test('submit califica, guarda las respuestas y pasa el examen a completed', async () => {
  const exam = await seedExam(ana, 1);
  const result = await service.submitExam(ana, exam.id, await answersFor(exam.id, [1, 0, 0]));
  assert.equal(result.correct, 2);
  assert.equal(result.total, 3);
  assert.equal(result.percentage, 67);
  assert.deepEqual(result.bySkill.map(skill => [skill.skill_name, skill.correct, skill.total]), [['Comunicación efectiva', 1, 2], ['Análisis de datos', 1, 1]]);
  assert.doesNotMatch(JSON.stringify(result), /secreta/);

  const saved = await repo.getExam(exam.id);
  assert.equal(saved.status, 'completed');
  assert.equal(saved.correct_count, 2);
  assert.equal(saved.total_count, 3);
  assert.ok(saved.completed_at);
  const rows = await repo.listQuestions([exam.id]);
  assert.deepEqual(rows.map(row => [row.worker_answer_index, row.is_correct]), [[1, true], [0, false], [0, true]]);
});

test('un segundo submit responde ALREADY_SUBMITTED sin tocar los resultados', async () => {
  const exam = await seedExam(ana, 1);
  await service.submitExam(ana, exam.id, await answersFor(exam.id, [1, 2, 0]));
  const error = await rejection(service.submitExam(ana, exam.id, await answersFor(exam.id, [0, 0, 1])));
  assert.equal(error.status, 409);
  assert.equal(error.code, 'ALREADY_SUBMITTED');
  assert.equal((await repo.getExam(exam.id)).correct_count, 3);
  assert.deepEqual((await repo.listQuestions([exam.id])).map(row => row.worker_answer_index), [1, 2, 0]);
});

test('dos envíos simultáneos: solo uno se acepta', async () => {
  const exam = await seedExam(ana, 1);
  const answers = await answersFor(exam.id, [1, 2, 0]);
  const results = await Promise.allSettled([service.submitExam(ana, exam.id, answers), service.submitExam(ana, exam.id, answers)]);
  assert.equal(results.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(results.find(item => item.status === 'rejected').reason.code, 'ALREADY_SUBMITTED');
});

test('submit del examen de otra persona responde 404 y no cambia nada', async () => {
  const exam = await seedExam(ana, 1);
  const error = await rejection(service.submitExam(luis, exam.id, await answersFor(exam.id, [1, 2, 0])));
  assert.equal(error.status, 404);
  assert.equal((await repo.getExam(exam.id)).status, 'approved');
});

test('respuestas incompletas responden INCOMPLETE_ANSWERS y no guardan nada', async () => {
  const exam = await seedExam(ana, 1);
  const answers = (await answersFor(exam.id, [1, 2, 0])).slice(0, 2);
  const error = await rejection(service.submitExam(ana, exam.id, answers));
  assert.equal(error.status, 400);
  assert.equal(error.code, 'INCOMPLETE_ANSWERS');
  assert.equal((await repo.getExam(exam.id)).status, 'approved');
  assert.deepEqual((await repo.listQuestions([exam.id])).map(row => row.worker_answer_index), [null, null, null]);
});

test('una versión reemplazada por otra más nueva ya no se puede responder', async () => {
  const old = await seedExam(ana, 1);
  await seedExam(ana, 2);
  const error = await rejection(service.submitExam(ana, old.id, await answersFor(old.id, [1, 2, 0])));
  assert.equal(error.status, 409);
  assert.equal(error.code, 'EXAM_NOT_AVAILABLE');
});

test('si falla guardar las respuestas el examen vuelve a quedar disponible', async () => {
  const exam = await seedExam(ana, 1);
  const answers = await answersFor(exam.id, [1, 2, 0]);
  repo.submitExam = async () => { throw new Error('caída de la base'); }; // el guardado es atómico: si cae, no cambia nada
  await rejection(service.submitExam(ana, exam.id, answers));
  const restored = await repo.getExam(exam.id);
  assert.equal(restored.status, 'approved');
  assert.equal(restored.completed_at, null);
});

test('results devuelve solo los exámenes completados propios, del más reciente al más antiguo', async () => {
  const first = await seedExam(ana, 1);
  await service.submitExam(ana, first.id, await answersFor(first.id, [1, 2, 0]));
  const second = await seedExam(ana, 2);
  await service.submitExam(ana, second.id, await answersFor(second.id, [0, 0, 1]));
  await seedExam(ana, 3);
  const other = await seedExam(luis, 1);
  await service.submitExam(luis, other.id, await answersFor(other.id, [1, 2, 0]));

  const results = await service.listResults(ana);
  assert.deepEqual(results.map(item => [item.version, item.correct, item.total, item.percentage]), [[2, 0, 3, 0], [1, 3, 3, 100]]);
  assert.equal(results[0].bySkill[0].skill_name, 'Comunicación efectiva');
});

// ─── Estado de Evaluaciones, entrega perezosa y plazo desde la primera apertura ───────────────────────────
const NOW = Date.parse('2026-10-01T10:00:00Z');
const day = (n) => new Date(NOW + n * 86_400_000).toISOString();

function withDeps({ assign, dueDays = 7 } = {}) {
  const events = [];
  repo = createMemoryDiagnosticRepository({ users: [], skills, dueDays: { co1: dueDays } });
  service = createDiagnosticExamService(repo, { assign, audit: { record: async (event) => { events.push(event); } }, now: () => NOW });
  return events;
}
const learner = { id: ana, company_id: 'co1' };

async function seedAuto(overrides = {}) {
  const exam = await seedExam(ana, 1);
  Object.assign(repo.state.exams.find((item) => item.id === exam.id), { source: 'auto_company', approved_at: day(-30), ...overrides });
  return exam;
}

test('un examen automático inicia su plazo al abrirse por primera vez, deja huella una sola vez y no se mueve después', async () => {
  const events = withDeps();
  const exam = await seedAuto();
  const first = await service.getPending(learner);
  assert.equal(first.state, 'ready');
  assert.equal(first.dueDays, 7);
  assert.equal(first.exam.id, exam.id);
  assert.equal(first.exam.dueAt, day(7), 'los días cuentan desde hoy, no desde que se asignó hace 30');
  assert.deepEqual(events.map((event) => event.action), ['exam_opened']);
  assert.deepEqual([events[0].actorType, events[0].subjectId, events[0].companyId], ['employee', exam.id, 'co1']);

  const later = createDiagnosticExamService(repo, { audit: { record: async (event) => { events.push(event); } }, now: () => NOW + 3 * 86_400_000 });
  const second = await later.getPending(learner);
  assert.equal(second.exam.dueAt, day(7), 'abrirlo de nuevo no reinicia el plazo');
  assert.equal(events.length, 1);
  assert.doesNotMatch(JSON.stringify(first), /correct_index|secreta|first_opened_at|approvedAt/);
});

test('un examen manual o antiguo conserva el plazo desde su aprobación y no marca apertura; sin días definidos no hay fecha', async () => {
  const events = withDeps();
  await seedAuto({ source: 'manual', approved_at: day(-2) });
  const manual = await service.getPending(learner);
  assert.equal(manual.exam.dueAt, day(5));
  assert.equal(repo.state.exams[0].first_opened_at ?? null, null);
  assert.equal(events.length, 0);

  withDeps({ dueDays: null });
  await seedAuto();
  assert.equal((await service.getPending(learner)).exam.dueAt, null);
});

test('si no hay examen se intenta entregar: queda listo, o "preparando" si el banco aún no existe o la publicación está retenida', async () => {
  withDeps({ assign: async () => ({ action: 'preparing' }) });
  assert.deepEqual(await service.getPending(learner), { exam: null, state: 'preparing', dueDays: 7 });

  withDeps({ assign: async () => ({ action: 'held' }) });
  assert.equal((await service.getPending(learner)).state, 'preparing');

  withDeps({ assign: async () => ({ action: 'not_eligible', reason: 'no_cargo' }) });
  assert.equal((await service.getPending(learner)).state, 'none');

  const assigned = [];
  withDeps({ assign: async (userId, options) => { assigned.push([userId, options.reason]); await seedAuto(); return { action: 'assigned' }; } });
  const result = await service.getPending(learner);
  assert.equal(result.state, 'ready');
  assert.deepEqual(assigned, [[ana, 'pending_check']]);
  assert.equal(result.exam.dueAt, day(7));
});

test('quien ya respondió su examen no dispara otra entrega, y un fallo al entregar no rompe la consulta', async () => {
  let calls = 0;
  withDeps({ assign: async () => { calls += 1; return { action: 'assigned' }; } });
  await seedExam(ana, 1, { status: 'completed', completed_at: day(-1) });
  assert.equal((await service.getPending(learner)).state, 'none');
  assert.equal(calls, 0);

  const silent = console.error; console.error = () => {};
  try {
    withDeps({ assign: async () => { throw new Error('boom'); } });
    assert.deepEqual(await service.getPending(learner), { exam: null, state: 'none', dueDays: 7 });
  } finally { console.error = silent; }
});

test('enviar el examen deja huella con la empresa, y si la huella falla el envío igual cuenta', async () => {
  const events = withDeps();
  const exam = await seedExam(ana, 1);
  const submitted = await service.submitExam(ana, exam.id, await answersFor(exam.id, [1, 2, 0]), { companyId: 'co1' });
  assert.equal(submitted.correct, 3);
  assert.deepEqual(events.map((event) => [event.action, event.companyId, event.details.question_count]), [['exam_submitted', 'co1', 3]]);

  const silent = console.error; console.error = () => {};
  try {
    repo = createMemoryDiagnosticRepository({ users: [], skills });
    service = createDiagnosticExamService(repo, { audit: { record: async () => { throw new Error('boom'); } } });
    const other = await seedExam(luis, 1);
    assert.equal((await service.submitExam(luis, other.id, await answersFor(other.id, [1, 2, 0]))).correct, 3);
  } finally { console.error = silent; }
});
