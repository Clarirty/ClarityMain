import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateExamQuestions } from '../services/gemini/diagnosticExamGenerator.js';
import { GeminiUnavailableError } from '../services/gemini/geminiClient.js';
import { buildVerifyPrompt, jaccard, lengthBiasProblem, parseVerification, similarityProblem } from '../services/gemini/qualityChecks.js';
import { isVerifyPrompt, judge, verifyItems } from './helpers/fakeGemini.js';

const SKILL = { id: 'sk-1', skill: 'Orden operativo', description: 'd', categoryName: 'Operación' };
const SKILL_2 = { id: 'sk-2', skill: 'Trabajo en equipo', description: 'd', categoryName: 'Personas' };

// Una pregunta con las 4 opciones de un largo dado: la correcta mide `correct` caracteres y las demás `other`.
const pad = (label, length) => (label + ' ' + 'detalle '.repeat(40)).slice(0, length).trim();
// Palabras únicas por etiqueta y sin separadores (los guiones de un id partirían las palabras y las harían coincidir).
const word = (tag, index, k) => `termino${tag.replace(/[^a-z]/gi, '')}${'abcdefgh'[k]}${'xyz'[index]}`;
const question = (tag, index, { correct = 60, other = 60, correctIndex = index % 4 } = {}) => ({
  question: `Escenario ${Array.from({ length: 8 }, (_unused, k) => word(tag, index, k)).join(' ')}: ¿qué haces primero en tu turno de trabajo?`,
  options: [0, 1, 2, 3].map((slot) => pad(`Opción${slot}${tag}${index}`, slot === correctIndex ? correct : other)),
  correct_index: correctIndex, rationale: 'Es la mejor porque prioriza lo importante y evita el error común.', facet: 'faceta', difficulty: 'basica',
});
const competency = (skill, tag, shape = {}) => ({ skill_id: skill.id, questions: [0, 1, 2].map((index) => question(`${tag}${skill.id}`, index, shape)) });
const respond = (...entries) => JSON.stringify({ competencies: entries });

/** Gemini simulado que va entregando las respuestas en orden y reparte las llamadas de verificación a `judgeWith`. */
function fakeGemini({ generate, verifier = judge }) {
  const calls = { generate: [], verify: [] };
  const queue = [...generate];
  return {
    calls,
    executePrompt: async (prompt) => {
      if (isVerifyPrompt(prompt)) { calls.verify.push(prompt); const result = verifier(prompt, calls.verify.length); if (result instanceof Error) throw result; return result; }
      calls.generate.push(prompt);
      const next = queue.length > 1 ? queue.shift() : queue[0];
      return typeof next === 'function' ? next(prompt) : next;
    },
  };
}
const run = (gemini, { skills = [SKILL], history = {}, verify = false, attempts = [] } = {}) =>
  generateExamQuestions({ jobTitle: 'Contador', skills, history }, { executePrompt: gemini.executePrompt, random: () => 0, verify, onAttempt: (info) => attempts.push(info) });

// ─── Controles puros ────────────────────────────────────────────────────────────────────────────
test('longitud: rechaza una competencia donde la correcta es claramente la más larga en 2 de 3 preguntas', () => {
  const biased = competency(SKILL, 'a', { correct: 120, other: 60 }).questions;
  assert.deepEqual(lengthBiasProblem(biased).indexes, [0, 1, 2]);
  assert.match(lengthBiasProblem(biased).reason, /la más larga/);
  assert.equal(lengthBiasProblem([biased[0], question('b', 1), question('c', 2)]), null, 'una sola sesgada no alcanza');
  assert.equal(lengthBiasProblem(competency(SKILL, 'a').questions), null);
});

test('longitud: hasta 10 % más larga se tolera y las correctas más cortas nunca son problema', () => {
  assert.equal(lengthBiasProblem(competency(SKILL, 'a', { correct: 66, other: 60 }).questions), null);
  assert.equal(lengthBiasProblem(competency(SKILL, 'a', { correct: 30, other: 60 }).questions), null);
  assert.notEqual(lengthBiasProblem(competency(SKILL, 'a', { correct: 70, other: 60 }).questions), null);
});

test('similitud: detecta el mismo escenario con otras palabras y deja pasar escenarios distintos', () => {
  const previous = ['Al consolidar el registro diario de transacciones de software necesitas resaltar en rojo las celdas cuyo valor supere cinco mil pesos. ¿Qué procedimiento aplicas?'];
  const copy = [{ question: 'Al consolidar el registro mensual de transacciones de software necesitas resaltar en rojo las celdas cuyo valor total supere cinco mil pesos. ¿Qué haces?' }];
  const different = [{ question: 'Un proveedor entrega mercancía con empaques dañados y la bodega rechaza el pedido completo antes del cierre semanal. ¿Cómo gestionas el reclamo?' }];
  assert.deepEqual(similarityProblem(copy, previous).indexes, [0]);
  assert.match(similarityProblem(copy, previous).reason, /repite el escenario/);
  assert.equal(similarityProblem(different, previous), null);
  assert.equal(similarityProblem(copy, []), null);
  assert.equal(similarityProblem(copy, undefined), null);
});

test('similitud: las tildes y las mayúsculas no la esconden', () => {
  const previous = ['Revisión semanal de INVENTARIOS críticos en bodega central antes del despacho'];
  assert.equal(similarityProblem([{ question: 'revision semanal de inventarios criticos en bodega central antes del despacho' }], previous).indexes[0], 0);
  assert.equal(jaccard(new Set(), new Set()), 0);
});

test('verificación: el prompt no revela la clave y la respuesta se lee con tolerancia', () => {
  const items = [{ id: 'sk-1:0', question: '¿Qué haces?', options: ['uno', 'dos', 'tres', 'cuatro'], correct_index: 2 }];
  const prompt = buildVerifyPrompt(items);
  assert.doesNotMatch(prompt, /correct/);
  assert.deepEqual(verifyItems(prompt), [{ id: 'sk-1:0', pregunta: '¿Qué haces?', opciones: ['A) uno', 'B) dos', 'C) tres', 'D) cuatro'] }]);

  const verdicts = parseVerification({ results: [{ id: 'sk-1:0', mejor: ' c ', ortografia: ['  Acceptas ', '', 5] }, { id: 'otra', mejor: 'A' }] }, items);
  assert.deepEqual([...verdicts.keys()], ['sk-1:0']);
  assert.deepEqual(verdicts.get('sk-1:0'), { best: 2, spelling: ['Acceptas'] });
  assert.equal(parseVerification({ results: [{ id: 'sk-1:0', mejor: 'Z' }] }, items).get('sk-1:0').best, null);
  assert.equal(parseVerification(null, items), null);
  assert.equal(parseVerification({ otra: 1 }, items), null);
});

// ─── Integración en el generador ────────────────────────────────────────────────────────────────
test('longitud: se rechaza en el primer intento (con la corrección en el prompt) y se acepta si el segundo viene bien', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a', { correct: 130, other: 60 })), respond(competency(SKILL, 'b'))] });
  const questions = await run(gemini);

  assert.equal(gemini.calls.generate.length, 2);
  assert.match(gemini.calls.generate[1], /CORRECCIÓN: tu intento anterior para esta competencia fue rechazado porque: En 3 de 3 preguntas la opción correcta es claramente la más larga/);
  assert.equal(questions.length, 3);
  assert.ok(questions.every((item) => !item.quality_flag));
});

test('longitud: en el último intento se tolera sin marcar y no se pierde el banco', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a', { correct: 130, other: 60 }))] });
  const questions = await run(gemini);
  assert.equal(gemini.calls.generate.length, 2);
  assert.equal(questions.length, 3);
  assert.ok(questions.every((item) => !item.quality_flag));
});

test('escenario repetido: se rechaza una vez y, si Gemini insiste, se acepta pero la pregunta queda marcada', async () => {
  const previous = competency(SKILL, 'viejo').questions.map((item) => item.question);
  const copyOf = (tag) => ({ skill_id: SKILL.id, questions: previous.map((text, index) => ({ ...question(tag, index), question: `${text} ¿Y ahora qué haces?` })) });
  const gemini = fakeGemini({ generate: [respond(copyOf('n1'))] });
  const questions = await run(gemini, { history: { [SKILL.id]: { previousQuestions: previous } } });

  assert.equal(gemini.calls.generate.length, 2);
  assert.match(gemini.calls.generate[1], /repiten el escenario de una pregunta ya usada/);
  assert.equal(questions.length, 3);
  assert.ok(questions.every((item) => /^Control automático: .*repiten el escenario/.test(item.quality_flag)), 'las 3 quedan marcadas');
});

test('escenario repetido: si el segundo intento trae escenarios nuevos, queda limpio', async () => {
  const previous = competency(SKILL, 'viejo').questions.map((item) => item.question);
  const copy = { skill_id: SKILL.id, questions: previous.map((text, index) => ({ ...question('n', index), question: text })) };
  const gemini = fakeGemini({ generate: [respond(copy), respond(competency(SKILL, 'distinto'))] });
  const questions = await run(gemini, { history: { [SKILL.id]: { previousQuestions: previous } } });
  assert.ok(questions.every((item) => !item.quality_flag));
});

test('sin pedirlo, la verificación no se hace (no gasta una llamada más)', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'))] });
  await run(gemini);
  assert.equal(gemini.calls.verify.length, 0);
});

test('verificación: con un revisor de acuerdo, una sola llamada extra y sin marcas; queda registrada con su versión', async () => {
  const attempts = [];
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'), competency(SKILL_2, 'a'))] });
  const questions = await run(gemini, { skills: [SKILL, SKILL_2], verify: true, attempts });

  assert.equal(gemini.calls.generate.length, 1);
  assert.equal(gemini.calls.verify.length, 1, 'todas las competencias en una sola llamada');
  assert.equal(verifyItems(gemini.calls.verify[0]).length, 6);
  assert.ok(questions.every((item) => !item.quality_flag));
  const review = attempts.find((info) => info.purpose === 'verify');
  assert.deepEqual([review.promptVersion, review.outcome, review.requested], ['verify-v1', 'ok', ['sk-1', 'sk-2']]);
  assert.equal(attempts.find((info) => info.purpose === 'generate').promptVersion, 'exam-v3');
});

test('verificación: una clave que el revisor discute rechaza esa competencia y el reintento pide solo esa', async () => {
  const gemini = fakeGemini({
    generate: [respond(competency(SKILL, 'a'), competency(SKILL_2, 'a')), respond(competency(SKILL, 'b'))],
    verifier: (prompt, call) => judge(prompt, { wrongIds: call === 1 ? ['sk-1:1'] : [] }),
  });
  const questions = await run(gemini, { skills: [SKILL, SKILL_2], verify: true });

  assert.equal(gemini.calls.generate.length, 2);
  assert.match(gemini.calls.generate[1], /skill_id: sk-1/);
  assert.doesNotMatch(gemini.calls.generate[1], /skill_id: sk-2/);
  assert.match(gemini.calls.generate[1], /revisión independiente encontró problemas \(pregunta 2: una segunda revisión eligió como mejor otra opción/);
  assert.equal(questions.length, 6);
  assert.ok(questions.every((item) => !item.quality_flag));
});

test('verificación: si la discrepancia persiste en el último intento, la pregunta se acepta pero queda marcada (solo esa)', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'))], verifier: (prompt) => judge(prompt, { wrongIds: ['sk-1:1'] }) });
  const questions = await run(gemini, { verify: true });

  assert.equal(questions.length, 3);
  const flagged = questions.filter((item) => item.quality_flag);
  assert.equal(flagged.length, 1);
  assert.match(flagged[0].quality_flag, /^Verificación automática: una segunda revisión eligió como mejor otra opción/);
});

test('verificación: una errata real (la palabra está en el texto) rechaza la competencia con la palabra en la corrección', async () => {
  const withTypo = competency(SKILL, 'a');
  withTypo.questions[0].question = `${withTypo.questions[0].question} Acceptas la propuesta`;
  const gemini = fakeGemini({
    generate: [respond(withTypo), respond(competency(SKILL, 'b'))],
    verifier: (prompt, call) => judge(prompt, { spelling: call === 1 ? { 'sk-1:0': ['Acceptas'] } : {} }),
  });
  await run(gemini, { verify: true });
  assert.equal(gemini.calls.generate.length, 2);
  assert.match(gemini.calls.generate[1], /posible error de ortografía: Acceptas/);
});

test('verificación: si el revisor no responde o responde mal, se sigue sin él y queda constancia', async () => {
  for (const [verifier, expected] of [
    [() => new GeminiUnavailableError({ quotaExhausted: true, retryAfterSeconds: 60, failures: [] }), 'quota'],
    [() => new GeminiUnavailableError({ quotaExhausted: false, retryAfterSeconds: null, failures: [] }), 'unavailable'],
    [() => 'esto no es json', 'invalid'],
    [() => JSON.stringify({ otra: 1 }), 'invalid'],
  ]) {
    const attempts = [];
    const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'))], verifier });
    const questions = await run(gemini, { verify: true, attempts });
    assert.equal(questions.length, 3);
    assert.ok(questions.every((item) => !item.quality_flag));
    assert.equal(attempts.find((info) => info.purpose === 'verify').outcome, expected);
    assert.equal(gemini.calls.generate.length, 1, 'no se vuelve a generar por una revisión caída');
  }
});

test('lo que ya estaba bien sigue igual: preguntas válidas con opciones parejas no reciben marcas ni reintentos', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'))] });
  const questions = await run(gemini, { verify: true });
  assert.equal(gemini.calls.generate.length, 1);
  assert.equal(questions.length, 3);
  assert.deepEqual(Object.keys(questions[0]).sort(), ['category_name', 'correct_index', 'difficulty', 'facet', 'options', 'question', 'rationale', 'skill_id', 'skill_name']);
});

test('formato: se acepta la lista de competencias sin el objeto que la envuelve, también en la revisión', async () => {
  const bare = JSON.stringify([competency(SKILL, 'a')]);
  const gemini = fakeGemini({
    generate: [bare],
    verifier: (prompt) => JSON.stringify(JSON.parse(judge(prompt)).results),
  });
  const attempts = [];
  const questions = await run(gemini, { verify: true, attempts });

  assert.equal(questions.length, 3);
  assert.equal(gemini.calls.generate.length, 1, 'no hizo falta reintentar');
  assert.equal(attempts.find((info) => info.purpose === 'verify').outcome, 'ok');
  assert.ok(questions.every((item) => !item.quality_flag));
});

test('lectura de JSON: una coma sobrante antes de } o ] se repara; lo demás sigue siendo inválido', async () => {
  const { parseGeminiJsonResponse } = await import('../services/gemini/geminiClient.js');
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.deepEqual(parseGeminiJsonResponse('{"a":1,"b":[1,2,],}'), { a: 1, b: [1, 2] });
    assert.deepEqual(parseGeminiJsonResponse('```json\n[{"a":1,},\n]\n```'), [{ a: 1 }]);
    assert.deepEqual(parseGeminiJsonResponse('{"a":1}'), { a: 1 });
    assert.equal(parseGeminiJsonResponse('{"a":1'), null, 'truncado: no se inventa nada');
    assert.equal(parseGeminiJsonResponse('texto suelto'), null);
    assert.equal(parseGeminiJsonResponse(''), null);
  } finally {
    console.warn = warn;
  }
});

test('ortografía: solo se cree una errata si la palabra aparece tal cual en la pregunta (el revisor inventa palabras sin tilde)', async () => {
  const { confirmedMisspellings } = await import('../services/gemini/qualityChecks.js');
  const item = { question: 'Tú Aceptas la propuesta y envías la información técnica del año.', options: ['Evaluyes el costo', 'Revisas la documentación', 'Delegas', 'Esperas'] };
  assert.deepEqual(confirmedMisspellings(['Aceptas', 'evaluyes'], item), ['Aceptas', 'evaluyes'], 'aparecen tal cual (sin importar mayúsculas)');
  assert.deepEqual(confirmedMisspellings(['informacion', 'tecnica', 'ano', 'documentacion', 'envias'], item), [], 'son versiones sin tilde de palabras bien escritas');
  assert.deepEqual(confirmedMisspellings([], item), []);
});

test('ortografía: una errata inventada por el revisor no rechaza ni marca la competencia', async () => {
  const gemini = fakeGemini({ generate: [respond(competency(SKILL, 'a'))], verifier: (prompt) => judge(prompt, { spelling: { 'sk-1:0': ['informacion', 'senalar'] } }) });
  const questions = await run(gemini, { verify: true });
  assert.equal(gemini.calls.generate.length, 1);
  assert.ok(questions.every((item) => !item.quality_flag));
});
