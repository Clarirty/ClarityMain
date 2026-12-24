import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createLaboratoryExamService } from '../services/diagnostic/laboratoryExamService.js';
import { createDiagnosticExamService } from '../services/diagnostic/diagnosticExamService.js';
import { DiagnosticGenerationError } from '../services/gemini/diagnosticExamGenerator.js';
import { createMemoryDiagnosticRepository } from './helpers/memoryDiagnosticRepository.js';

const ana = randomUUID(), luis = randomUUID(), comm = randomUUID(), analysis = randomUUID();
const users = [
  { id: ana, full_name: 'Ana Pérez', email: 'ana@empresa.com', company_id: 'c1', company_name: 'ClarityLearning' },
  { id: luis, full_name: 'Luis Gómez', email: 'luis@empresa.com', company_id: 'c1', company_name: 'ClarityLearning' },
];
const skills = [
  { id: comm, skill: 'Comunicación efectiva', description: 'd', categoryName: 'Blandas', subcategoryName: 'Interpersonal' },
  { id: analysis, skill: 'Análisis de datos', description: 'd', categoryName: 'Técnicas', subcategoryName: 'Datos' },
];

const question = (skill_id, n, extra = {}) => ({ skill_id, skill_name: 'x', question: `Pregunta ${n}`, options: ['a', 'b', 'c', 'd'], correct_index: 1, rationale: `Porque ${n}`, facet: 'f', difficulty: 'intermedia', ...extra });
const payload = (userId, extra = {}) => ({ userId, jobTitle: 'Analista de Datos', skillIds: [comm, analysis], questions: [question(comm, 1), question(comm, 2), question(analysis, 3)], ...extra });

let repo, generateCalls, service;
beforeEach(() => {
  repo = createMemoryDiagnosticRepository({ users, skills, goals: { [ana]: 'Presentar un tablero' } });
  generateCalls = [];
  service = createLaboratoryExamService(repo, {
    generate: async args => { generateCalls.push(args); return args.skills.map(skill => question(skill.id, 9, { skill_name: skill.skill })); },
  });
});

const rejection = promise => promise.then(() => assert.fail('debía rechazar'), error => error);

test('guardar sin examId crea la versión 1 y luego la 2, con copia de las preguntas y su explicación', async () => {
  const first = await service.saveDefinitiveExam(payload(ana));
  const second = await service.saveDefinitiveExam(payload(ana));
  assert.equal(first.exam.version, 1);
  assert.equal(second.exam.version, 2);
  assert.equal(first.exam.status, 'approved');
  const rows = await repo.listQuestions([second.exam.id]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].question_text, 'Pregunta 1');
  assert.equal(rows[0].rationale, 'Porque 1');
  assert.deepEqual(repo.state.jobTitleSkills.at(-1), { jobTitle: 'analista de datos', skillIds: [comm, analysis] });
});

test('guardar una cuarta versión sin confirmRetention responde RETENTION_CONFIRMATION_REQUIRED y no cambia nada', async () => {
  for (let i = 0; i < 3; i++) await service.saveDefinitiveExam(payload(ana));
  const error = await rejection(service.saveDefinitiveExam(payload(ana)));
  assert.equal(error.status, 409);
  assert.equal(error.code, 'RETENTION_CONFIRMATION_REQUIRED');
  assert.deepEqual(error.toDelete.map(item => item.version), [1]);
  assert.equal((await repo.listExamsByUser(ana)).length, 3);
});

test('con confirmRetention borra la versión más antigua y sus preguntas', async () => {
  for (let i = 0; i < 3; i++) await service.saveDefinitiveExam(payload(ana));
  const oldest = (await repo.listExamsByUser(ana)).find(exam => exam.version === 1);
  const saved = await service.saveDefinitiveExam(payload(ana, { confirmRetention: true }));
  assert.equal(saved.exam.version, 4);
  assert.deepEqual(saved.deletedVersions, [1]);
  assert.deepEqual((await repo.listExamsByUser(ana)).map(exam => exam.version).sort(), [2, 3, 4]);
  assert.equal((await repo.listQuestions([oldest.id])).length, 0);
});

test('guardar una versión de otra persona no toca las versiones de Ana', async () => {
  await service.saveDefinitiveExam(payload(ana));
  const luisExam = await service.saveDefinitiveExam(payload(luis));
  assert.equal(luisExam.exam.version, 1);
  assert.equal((await repo.listExamsByUser(ana)).length, 1);
});

test('editar una versión sin responder reemplaza sus preguntas', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  await service.saveDefinitiveExam(payload(ana, { examId: exam.id, questions: [question(comm, 7)] }));
  const rows = await repo.listQuestions([exam.id]);
  assert.deepEqual(rows.map(row => row.question_text), ['Pregunta 7']);
  assert.equal((await repo.listExamsByUser(ana)).length, 1);
});

test('editar una versión con completed_at responde EXAM_ALREADY_ANSWERED', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  await repo.updateExam(exam.id, { status: 'completed', completed_at: '2026-09-10T00:00:00Z' });
  const error = await rejection(service.saveDefinitiveExam(payload(ana, { examId: exam.id })));
  assert.equal(error.status, 409);
  assert.equal(error.code, 'EXAM_ALREADY_ANSWERED');
});

test('un choque del índice (user_id, version) responde VERSION_CONFLICT', async () => {
  repo.failNextInsertWith = '23505';
  const error = await rejection(service.saveDefinitiveExam(payload(ana)));
  assert.equal(error.status, 409);
  assert.equal(error.code, 'VERSION_CONFLICT');
});

test('si falla guardar las preguntas se borra la versión recién creada y no se pierde ninguna anterior', async () => {
  await service.saveDefinitiveExam(payload(ana));
  repo.failQuestionInsert = true;
  await rejection(service.saveDefinitiveExam(payload(ana)));
  repo.failQuestionInsert = false;
  assert.deepEqual((await repo.listExamsByUser(ana)).map(exam => exam.version), [1]);
});

test('un examen sin preguntas o con opciones inválidas se rechaza con 400', async () => {
  assert.equal((await rejection(service.saveDefinitiveExam(payload(ana, { questions: [] })))).status, 400);
  assert.equal((await rejection(service.saveDefinitiveExam(payload(ana, { questions: [question(comm, 1, { options: ['solo una'] })] })))).status, 400);
  assert.equal((await rejection(service.saveDefinitiveExam(payload(ana, { questions: [question(comm, 1, { correct_index: 7 })] })))).status, 400);
});

test('guardar para una persona inexistente responde 404', async () => {
  assert.equal((await rejection(service.saveDefinitiveExam(payload(randomUUID())))).status, 404);
});

test('generate pasa al generador el historial de la persona, su objetivo y devuelve la próxima versión', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  const rows = await repo.listQuestions([exam.id]);
  await repo.setAnswers(exam.id, rows.map((row, i) => ({ question_id: row.id, answer_index: i === 2 ? 1 : 0, is_correct: i === 2 })));
  await repo.updateExam(exam.id, { status: 'completed', completed_at: '2026-09-20T00:00:00Z' });

  const result = await service.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista de Datos', skillIds: [comm, analysis] });
  assert.equal(result.nextVersion, 2);
  assert.equal(generateCalls[0].goal, 'Presentar un tablero');
  assert.equal(generateCalls[0].history[comm].status, 'weak');
  assert.deepEqual(generateCalls[0].history[comm].previousQuestions, ['Pregunta 1', 'Pregunta 2']);
  assert.equal(result.adaptive.hasHistory, true);
  assert.deepEqual(result.adaptive.weak, ['Comunicación efectiva']);
  assert.equal(result.questions.length, 2);
});

test('generate sin versiones previas no inventa historial', async () => {
  const result = await service.generateDiagnosticExam({ userId: luis, jobTitle: 'Analista', skillIds: [comm] });
  assert.equal(result.nextVersion, 1);
  assert.equal(result.adaptive.hasHistory, false);
  assert.deepEqual(generateCalls[0].history, {});
});

test('si Gemini falla responde 502 GENERATION_FAILED con las competencias y no guarda nada', async () => {
  const failing = createLaboratoryExamService(repo, { generate: async () => { throw new DiagnosticGenerationError([{ skill_id: comm, skill_name: 'Comunicación efectiva', reason: 'x' }]); } });
  const error = await rejection(failing.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista', skillIds: [comm] }));
  assert.equal(error.status, 502);
  assert.equal(error.code, 'GENERATION_FAILED');
  assert.equal(error.failedSkills[0].skill_name, 'Comunicación efectiva');
  assert.equal(repo.state.exams.length, 0);
});

test('regenerateCompetency genera solo la competencia pedida', async () => {
  const questions = await service.regenerateCompetency({ userId: ana, jobTitle: 'Analista', skillId: analysis });
  assert.deepEqual(generateCalls[0].skills.map(skill => skill.id), [analysis]);
  assert.equal(questions.length, 1);
});

test('getAllExams agrupa por persona, trae la vigente al frente y calcula el porcentaje solo de versiones respondidas', async () => {
  const v1 = (await service.saveDefinitiveExam(payload(ana))).exam;
  const rows = await repo.listQuestions([v1.id]);
  await repo.setAnswers(v1.id, rows.map((row, i) => ({ question_id: row.id, answer_index: 1, is_correct: i < 2 })));
  await repo.updateExam(v1.id, { status: 'completed', completed_at: '2026-09-12T00:00:00Z', correct_count: 2, total_count: 3 });
  const v2 = (await service.saveDefinitiveExam(payload(ana))).exam;
  await service.saveDefinitiveExam(payload(luis));

  const fichas = await service.getAllExams();
  assert.equal(fichas.length, 2);
  const anaFicha = fichas.find(ficha => ficha.user.id === ana);
  assert.equal(anaFicha.id, v2.id);
  assert.equal(anaFicha.user.companies.name, 'ClarityLearning');
  assert.deepEqual(anaFicha.versions.map(version => version.version), [2, 1]);
  assert.equal(anaFicha.versions[0].percentage, null);
  assert.equal(anaFicha.versions[1].percentage, 67);
  assert.equal(anaFicha.totalQuestions, 3);
  assert.deepEqual([...anaFicha.skillIds].sort(), [comm, analysis].sort());
  // La lista no lleva el texto de las preguntas: se piden al abrir la ficha.
  assert.equal('questions' in anaFicha, false);
});

test('getExamDetail trae las respuestas de la persona y el resultado por competencia', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  const rows = await repo.listQuestions([exam.id]);
  await repo.setAnswers(exam.id, rows.map((row, i) => ({ question_id: row.id, answer_index: i === 0 ? 0 : 1, is_correct: i !== 0 })));
  await repo.updateExam(exam.id, { status: 'completed', completed_at: '2026-09-12T00:00:00Z', correct_count: 2, total_count: 3 });
  const detail = await service.getExamDetail(exam.id);
  assert.equal(detail.result.correct, 2);
  assert.equal(detail.result.percentage, 67);
  assert.deepEqual(detail.result.bySkill.map(skill => [skill.skill_name, skill.correct, skill.total]), [['Comunicación efectiva', 1, 2], ['Análisis de datos', 1, 1]]);
  assert.equal(detail.questions[0].answer_index, 0);
  assert.equal(detail.questions[0].is_correct, false);
  assert.equal(detail.person.full_name, 'Ana Pérez');
});

test('getExamReport devuelve un PDF de la versión elegida', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  const report = await service.getExamReport(exam.id);
  assert.match(report.filename, /^examen-diagnostico-v1-ana-perez\.pdf$/);
  assert.equal(report.pdf.subarray(0, 4).toString(), '%PDF');
});

test('getExamDetail oculta la clave de un examen sin responder cuando se pide', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  const hidden = await service.getExamDetail(exam.id, { hidePendingAnswers: true });
  assert.ok(hidden.questions.every(item => !('correct_index' in item) && !('rationale' in item)));
  assert.ok((await service.getExamDetail(exam.id)).questions.every(item => 'correct_index' in item));
  assert.equal((await service.getExamReport(exam.id, { hidePendingAnswers: true })).pdf.subarray(0, 4).toString(), '%PDF');
});

test('deleteExamVersion borra solo la versión elegida y deja las otras y sus resultados', async () => {
  const { exam } = await service.saveDefinitiveExam(payload(ana));
  const second = (await service.saveDefinitiveExam(payload(ana))).exam;
  await service.saveDefinitiveExam(payload(luis));
  await service.deleteExamVersion(exam.id);
  assert.deepEqual((await repo.listExamsByUser(ana)).map(item => item.id), [second.id]);
  assert.equal((await repo.listExamsByUser(luis)).length, 1);
  assert.equal(repo.state.questions.every(row => row.exam_id !== exam.id), true);
  assert.equal(repo.state.questions.some(row => row.exam_id === second.id), true);
});

test('deleteExamVersion de un examen inexistente responde 404', async () => {
  assert.equal((await rejection(service.deleteExamVersion(randomUUID()))).status, 404);
});

test('al borrar la vigente, la anterior pasa a la ficha y el dashboard solo ve resultados conservados', async () => {
  const first = (await service.saveDefinitiveExam(payload(ana))).exam;
  const second = (await service.saveDefinitiveExam(payload(ana))).exam;
  for (const exam of [first, second]) {
    await repo.updateExam(exam.id, { status: 'completed', completed_at: '2026-09-20T00:00:00Z', correct_count: 1, total_count: 3 });
  }
  await service.deleteExamVersion(second.id);
  const [ficha] = await service.getAllExams();
  assert.equal(ficha.id, first.id);
  assert.deepEqual(ficha.versions.map(version => version.version), [1]);
  const results = await createDiagnosticExamService(repo).listResults(ana);
  assert.deepEqual(results.map(result => result.id), [first.id]);
});

test('si Gemini se quedó sin cuota responde 503 GEMINI_QUOTA con el tiempo de espera en lenguaje claro', async () => {
  const exhausted = createLaboratoryExamService(repo, { generate: async () => { throw new DiagnosticGenerationError([{ skill_id: comm, skill_name: 'Comunicación efectiva', reason: 'x' }], { quotaExhausted: true, retryAfterSeconds: 7200 }); } });
  const error = await rejection(exhausted.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista', skillIds: [comm] }));
  assert.equal(error.status, 503);
  assert.equal(error.code, 'GEMINI_QUOTA');
  assert.equal(error.retryAfterSeconds, 7200);
  assert.match(error.message, /límite de uso/);
  assert.match(error.message, /2 horas/);
});

test('el aviso de cuota usa minutos cuando falta menos de una hora y no inventa tiempo si se desconoce', async () => {
  const quotaError = seconds => createLaboratoryExamService(repo, { generate: async () => { throw new DiagnosticGenerationError([{ skill_id: comm, skill_name: 'x', reason: 'x' }], { quotaExhausted: true, retryAfterSeconds: seconds }); } });
  assert.match((await rejection(quotaError(1500).generateDiagnosticExam({ userId: ana, jobTitle: 'A', skillIds: [comm] }))).message, /25 minutos/);
  assert.doesNotMatch((await rejection(quotaError(null).generateDiagnosticExam({ userId: ana, jobTitle: 'A', skillIds: [comm] }))).message, /se renueva en/);
});

test('guardar acepta más de 9 competencias y recorta explicaciones muy largas en vez de rechazar', async () => {
  const many = Array.from({ length: 12 }, () => randomUUID());
  const { exam } = await service.saveDefinitiveExam(payload(ana, { skillIds: many, questions: [question(comm, 1, { rationale: 'x'.repeat(4000) })] }));
  const [row] = await repo.listQuestions([exam.id]);
  assert.equal(row.rationale.length, 3000);
});

for (const [name, questions, expected] of [
  ['una pregunta sin competencia', [question(comm, 1), question('', 2, { skill_id: '' })], /pregunta 2.*competencia/],
  ['una pregunta sin texto', [question(comm, 1, { question: '   ' })], /pregunta 1.*texto/],
  ['una opción vacía', [question(comm, 1), question(comm, 2, { options: ['a', '', 'c', 'd'] })], /pregunta 2.*opciones/],
  ['una respuesta correcta fuera de rango', [question(comm, 1, { correct_index: 7 })], /pregunta 1.*respuesta correcta/],
]) {
  test(`el rechazo por ${name} dice qué pregunta y qué campo`, async () => {
    const error = await rejection(service.saveDefinitiveExam(payload(ana, { questions })));
    assert.equal(error.status, 400);
    assert.equal(error.code, 'INVALID_EXAM');
    assert.match(error.message, expected);
  });
}

test('un examen sin ninguna pregunta se rechaza con un mensaje general', async () => {
  const error = await rejection(service.saveDefinitiveExam(payload(ana, { questions: [] })));
  assert.equal(error.status, 400);
  assert.match(error.message, /al menos una pregunta/);
});

test('generar con más de 9 competencias responde 400 TOO_MANY_SKILLS y no llama a Gemini', async () => {
  const ids = Array.from({ length: 10 }, () => randomUUID());
  const error = await rejection(service.generateDiagnosticExam({ userId: ana, jobTitle: 'Analista', skillIds: ids }));
  assert.equal(error.status, 400);
  assert.equal(error.code, 'TOO_MANY_SKILLS');
  assert.match(error.message, /máximo 9/);
  assert.equal(generateCalls.length, 0);
});

test('regenerar una competencia no se ve afectado por el máximo', async () => {
  assert.equal((await service.regenerateCompetency({ userId: ana, jobTitle: 'Analista', skillId: comm })).length, 1);
});

test('guardar un examen con preguntas de más de 9 competencias responde 400 TOO_MANY_SKILLS', async () => {
  const questions = Array.from({ length: 10 }, (_, i) => question(`skill-${i}`, i));
  const error = await rejection(service.saveDefinitiveExam(payload(ana, { questions })));
  assert.equal(error.status, 400);
  assert.equal(error.code, 'TOO_MANY_SKILLS');
});

test('guardar un examen con exactamente 9 competencias es válido', async () => {
  const questions = Array.from({ length: 9 }, (_, i) => question(`skill-${i}`, i));
  const { exam } = await service.saveDefinitiveExam(payload(ana, { questions }));
  assert.equal((await repo.listQuestions([exam.id])).length, 9);
});

test('getTargetContext devuelve info del trabajador, objetivo personal y respuestas de la empresa', async () => {
  const orgUsers = [{ id: ana, full_name: 'Ana Pérez', email: 'ana@empresa.com', cargo: 'Contadora', cargo_status: 'confirmed', company_id: 'c1', company_name: 'ClarityLearning', workos_organization_id: 'org_1' }];
  const orgRepo = createMemoryDiagnosticRepository({ users: orgUsers, skills, goals: { [ana]: 'Dominar análisis financiero' } });
  const orgService = createLaboratoryExamService(orgRepo, {
    getCompanyContext: async orgId => (orgId === 'org_1' ? { answers: { activity: { final: 'Consultoría contable' } }, details: { industry: 'Finanzas' }, updatedAt: '2026-10-01T00:00:00Z' } : null),
  });
  await orgService.saveDefinitiveExam(payload(ana));

  const ctx = await orgService.getTargetContext(ana);
  assert.equal(ctx.worker.cargo, 'Contadora');
  assert.equal(ctx.jobTitle, 'Contadora');
  assert.equal(ctx.skillSource, null);
  assert.equal(ctx.personalContext.goalSummary, 'Dominar análisis financiero');
  assert.equal(ctx.companyContext.answers.activity.final, 'Consultoría contable');
  assert.equal(ctx.companyContext.details.industry, 'Finanzas');
});

test('getTargetContext de una persona inexistente responde 404', async () => {
  assert.equal((await rejection(service.getTargetContext(randomUUID()))).status, 404);
});
