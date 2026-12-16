import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DiagnosticGenerationError, generateExamQuestions } from '../services/gemini/diagnosticExamGenerator.js';
import { GeminiUnavailableError, executeGeminiPrompt, resetGeminiCooldowns } from '../services/gemini/geminiClient.js';

const comm = { id: 's-comm', skill: 'Comunicación efectiva', description: 'd', categoryName: 'Blandas', subcategoryName: 'Interpersonal' };
const excel = { id: 's-excel', skill: 'Excel avanzado', description: 'd', categoryName: 'Técnicas y Digitales', subcategoryName: 'Ofimática' };

const item = (n) => ({
  question: `Escenario ${n}: un cliente interno te escribe porque el informe del trimestre llegó tarde y necesitas decidir cómo responderle hoy.`,
  options: [`Opción A${n} con una acción concreta`, `Opción B${n} con otra acción concreta`, `Opción C${n} con una tercera acción`, `Opción D${n} con una cuarta acción`],
  correct_index: 1,
  rationale: 'La mejor respuesta combina transparencia y un plan con fecha.',
  facet: `faceta ${n}`,
  difficulty: 'intermedia',
});
const good = [item(1), item(2), item(3)];
const reply = (entries) => JSON.stringify({ competencies: entries.map(([id, questions]) => ({ skill_id: id, questions })) });

test('cada intento se reporta con lo pedido, lo aceptado y el resultado', async () => {
  const attempts = [];
  const replies = ['no es json', reply([[comm.id, good]])];
  await generateExamQuestions({ jobTitle: 'Analista', skills: [comm], history: {} }, {
    executePrompt: async () => replies.shift(),
    onAttempt: (info) => attempts.push(info),
  });
  assert.deepEqual(attempts.map((a) => [a.attempt, a.outcome, a.requested, a.accepted]), [
    [1, 'invalid', [comm.id], []],
    [2, 'ok', [comm.id], [comm.id]],
  ]);
  assert.match(attempts[0].prompt, /Comunicación efectiva/);
  assert.match(attempts[1].prompt, /CORRECCIÓN/);
});

test('si una competencia nunca sale bien, el error entrega las que sí salieron', async () => {
  const bad = [item(1), item(1), item(3)];
  const attempts = [];
  const error = await generateExamQuestions({ jobTitle: 'Analista', skills: [comm, excel], history: {} }, {
    executePrompt: async () => reply([[comm.id, good], [excel.id, bad]]),
    onAttempt: (info) => attempts.push(info),
  }).then(() => assert.fail('debía rechazar'), (e) => e);

  assert.ok(error instanceof DiagnosticGenerationError);
  assert.deepEqual(error.failedSkills.map((f) => f.skill_id), [excel.id]);
  assert.equal(error.partial.length, 3);
  assert.ok(error.partial.every((q) => q.skill_id === comm.id && q.options.length === 4));
  assert.deepEqual(attempts.map((a) => a.requested), [[comm.id, excel.id], [excel.id]]);
  assert.deepEqual(attempts.map((a) => a.accepted), [[comm.id], []]);
});

test('sin cuota se reporta una vez, no se reintenta y el error trae los segundos de espera', async () => {
  const attempts = [];
  const error = await generateExamQuestions({ jobTitle: 'Analista', skills: [comm], history: {} }, {
    executePrompt: async () => { throw new GeminiUnavailableError({ quotaExhausted: true, retryAfterSeconds: 120, failures: [] }); },
    onAttempt: (info) => attempts.push(info),
  }).then(() => assert.fail('debía rechazar'), (e) => e);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].outcome, 'quota');
  assert.equal(error.quotaExhausted, true);
  assert.equal(error.retryAfterSeconds, 120);
  assert.deepEqual(error.partial, []);
});

test('un fallo que no es de Gemini (un error de programa) no se disfraza de intento fallido', async () => {
  const attempts = [];
  await assert.rejects(
    generateExamQuestions({ jobTitle: 'Analista', skills: [comm], history: {} }, { executePrompt: async () => { throw new TypeError('bug'); }, onAttempt: (i) => attempts.push(i) }),
    TypeError,
  );
  assert.equal(attempts.length, 0);
});

test('el cliente de Gemini deja en `meta` el modelo que respondió', async () => {
  resetGeminiCooldowns();
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hola' }] } }] }) });
  const meta = {};
  const text = await executeGeminiPrompt('x', { apiKey: 'k', fetchImpl, models: ['modelo-uno'], meta });
  assert.equal(text, 'hola');
  assert.equal(meta.model, 'modelo-uno');
  // Sin `meta` sigue funcionando igual.
  assert.equal(await executeGeminiPrompt('x', { apiKey: 'k', fetchImpl, models: ['modelo-uno'] }), 'hola');
});
