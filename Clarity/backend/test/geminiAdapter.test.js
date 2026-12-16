import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeGeminiPrompt, getGeminiModels, determineSkillType, resetGeminiCooldowns, GeminiUnavailableError } from '../services/gemini/geminiAdapter.js';

const DEFAULTS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];

beforeEach(() => resetGeminiCooldowns());

function fakeFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const next = responses.shift();
    return { ok: next.status === 200, status: next.status, json: async () => next.json ?? {}, text: async () => JSON.stringify(next.json ?? {}) };
  };
  return { fetchImpl, calls };
}

const ok = text => ({ status: 200, json: { candidates: [{ content: { parts: [{ text }] } }] } });
const quota = (retryDelay, message = 'cuota agotada') => ({ status: 429, json: { error: { code: 429, message, details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay }] } } });
const busy = () => ({ status: 503, json: { error: { code: 503, message: 'high demand' } } });
const missing = message => ({ status: 404, json: { error: { code: 404, message } } });

test('getGeminiModels usa GEMINI_MODEL primero y luego los valores por defecto', () => {
  assert.deepEqual(getGeminiModels({}), DEFAULTS);
  assert.deepEqual(getGeminiModels({ GEMINI_MODEL: 'modelo-x' }), ['modelo-x', ...DEFAULTS]);
  assert.deepEqual(getGeminiModels({ GEMINI_MODEL: 'gemini-3.8-flash' }), ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
});

test('salta un modelo que responde 404 y usa el siguiente', async () => {
  const { fetchImpl, calls } = fakeFetch([missing('retirado'), ok('hola')]);
  const text = await executeGeminiPrompt('hola', { apiKey: 'k', fetchImpl });
  assert.equal(text, 'hola');
  assert.match(calls[0].url, /gemini-3\.5-flash-lite:generateContent/);
  assert.match(calls[1].url, /gemini-3\.1-flash-lite:generateContent/);
});

test('devuelve null y registra estado y mensaje cuando todos los modelos fallan', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { fetchImpl } = fakeFetch([missing('uno'), missing('dos'), missing('tres')]);
  assert.equal(await executeGeminiPrompt('hola', { apiKey: 'k', fetchImpl }), null);
  const logged = warn.mock.calls.map(call => call.arguments.join(' ')).join('\n');
  assert.match(logged, /404/);
  assert.match(logged, /uno/);
});

test('sin clave de API devuelve null sin llamar a la red', async () => {
  const { fetchImpl, calls } = fakeFetch([]);
  assert.equal(await executeGeminiPrompt('hola', { apiKey: '', fetchImpl }), null);
  assert.equal(calls.length, 0);
});

test('con json:true envía responseMimeType application/json y la temperatura', async () => {
  const { fetchImpl, calls } = fakeFetch([ok('{}')]);
  await executeGeminiPrompt('hola', { apiKey: 'k', fetchImpl, json: true, temperature: 0.9 });
  assert.equal(calls[0].body.generationConfig.responseMimeType, 'application/json');
  assert.equal(calls[0].body.generationConfig.temperature, 0.9);
});

test('determineSkillType no confunde "interpersonal" o "digitales" con herramientas', () => {
  assert.equal(determineSkillType('Comunicación efectiva', 'Blandas', 'Interpersonal'), 'soft_or_cognitive');
  assert.equal(determineSkillType('Pensamiento crítico', 'Cognitivas', 'Digitales de análisis'), 'soft_or_cognitive');
});

test('determineSkillType reconoce herramientas, metodologías y la categoría técnica', () => {
  assert.equal(determineSkillType('Excel avanzado', 'Ofimática', ''), 'tool');
  assert.equal(determineSkillType('Planificación ágil', 'Metodologías', 'Scrum'), 'methodology');
  assert.equal(determineSkillType('Modelado de datos', 'Técnicas y Digitales', 'Datos'), 'tool');
});

test('un 429 con retryDelay deja ese modelo en pausa y las siguientes llamadas no lo intentan', async () => {
  const first = fakeFetch([quota('600s'), ok('uno')]);
  assert.equal(await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl: first.fetchImpl, now: () => 1000 }), 'uno');
  const second = fakeFetch([ok('dos')]);
  assert.equal(await executeGeminiPrompt('b', { apiKey: 'k', fetchImpl: second.fetchImpl, now: () => 1000 + 599_000 }), 'dos');
  assert.match(second.calls[0].url, /gemini-3\.1-flash-lite:generateContent/);
  assert.equal(second.calls.length, 1);
});

test('la pausa termina cuando pasa el retryDelay', async () => {
  await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl: fakeFetch([quota('60s'), ok('uno')]).fetchImpl, now: () => 0 });
  const later = fakeFetch([ok('dos')]);
  await executeGeminiPrompt('b', { apiKey: 'k', fetchImpl: later.fetchImpl, now: () => 61_000 });
  assert.match(later.calls[0].url, /gemini-3\.5-flash-lite:generateContent/);
});

test('un 503 por alta demanda no deja el modelo en pausa', async () => {
  await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl: fakeFetch([busy(), ok('uno')]).fetchImpl, now: () => 0 });
  const next = fakeFetch([ok('dos')]);
  await executeGeminiPrompt('b', { apiKey: 'k', fetchImpl: next.fetchImpl, now: () => 1000 });
  assert.match(next.calls[0].url, /gemini-3\.5-flash-lite:generateContent/);
});

test('con throwOnFailure y todos los modelos sin cuota lanza GeminiUnavailableError con el tiempo de espera', async () => {
  const { fetchImpl } = fakeFetch([quota('300s'), quota('100s'), quota('200s')]);
  const error = await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl, now: () => 0, throwOnFailure: true }).then(() => null, cause => cause);
  assert.ok(error instanceof GeminiUnavailableError);
  assert.equal(error.quotaExhausted, true);
  assert.equal(error.retryAfterSeconds, 100);
  const again = fakeFetch([]);
  const immediate = await executeGeminiPrompt('b', { apiKey: 'k', fetchImpl: again.fetchImpl, now: () => 10_000, throwOnFailure: true }).then(() => null, cause => cause);
  assert.equal(immediate.quotaExhausted, true);
  assert.equal(immediate.retryAfterSeconds, 90);
  assert.equal(again.calls.length, 0);
});

test('con throwOnFailure y errores que no son de cuota quotaExhausted es falso', async () => {
  const { fetchImpl } = fakeFetch([busy(), busy(), busy()]);
  const error = await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl, now: () => 0, throwOnFailure: true }).then(() => null, cause => cause);
  assert.equal(error.quotaExhausted, false);
});

test('sin throwOnFailure sigue devolviendo null', async () => {
  const { fetchImpl } = fakeFetch([quota('60s'), quota('60s'), quota('60s')]);
  assert.equal(await executeGeminiPrompt('a', { apiKey: 'k', fetchImpl, now: () => 0 }), null);
});
