/**
 * Cliente de Google Gemini (REST v1beta): cascada de modelos, pausa de los modelos sin cuota,
 * causas de fallo y parseo defensivo de JSON. No contiene prompts: cada función (laboratorio,
 * diagnóstico, reescritura de la empresa) define los suyos y solo usa esto para enviarlos.
 */

// Google retira modelos con frecuencia y el plan gratuito limita las peticiones por día y por
// modelo. Los modelos "lite" van primero: responden en segundos y tienen cuota propia; el
// siguiente se prueba cuando uno falla. GEMINI_MODEL permite cambiarlo sin tocar código; antes de
// editar esta lista, consultar los modelos disponibles de la clave con GET /v1beta/models.
const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const DEFAULT_QUOTA_PAUSE_SECONDS = 60;
const DEFAULT_TIMEOUT_MS = 15000;

export function getGeminiModels(env = process.env) {
  const preferred = env.GEMINI_MODEL?.trim();
  return [...new Set([preferred, ...DEFAULT_GEMINI_MODELS].filter(Boolean))];
}

// Modelos sin cuota (HTTP 429): no se vuelven a intentar hasta que pase el tiempo que indica
// Google, así una petición no gasta segundos en un modelo que ya sabemos que rechazará la llamada.
const cooldowns = new Map();

export function resetGeminiCooldowns() {
  cooldowns.clear();
}

export class GeminiUnavailableError extends Error {
  constructor({ quotaExhausted, retryAfterSeconds, failures }) {
    super(quotaExhausted ? 'Gemini alcanzó su límite de uso por ahora.' : 'Gemini no respondió.');
    this.name = 'GeminiUnavailableError';
    this.quotaExhausted = quotaExhausted;
    this.retryAfterSeconds = retryAfterSeconds;
    this.failures = failures;
  }
}

async function readFailure(res) {
  try {
    const body = await res.json();
    const retryInfo = (body?.error?.details || []).find((detail) => typeof detail?.retryDelay === 'string');
    const seconds = retryInfo ? Number.parseFloat(retryInfo.retryDelay) : NaN;
    return {
      message: body?.error?.message || JSON.stringify(body).slice(0, 200),
      retryAfterSeconds: Number.isFinite(seconds) ? Math.ceil(seconds) : null,
    };
  } catch {
    return { message: 'sin detalle', retryAfterSeconds: null };
  }
}

// Con una clave inválida Gemini responde 400 (no 401): hay que mirar el mensaje.
const INVALID_KEY = /API_KEY_INVALID|API key not valid/i;

/** La causa más relevante cuando todos los modelos fallaron. */
const FAILURE_PRIORITY = ['not_configured', 'quota', 'timeout', 'unavailable'];

/**
 * Invoca a Gemini con cascada de fallback entre modelos. Devuelve `{ text }` si algún modelo
 * respondió, o `{ failure, failures }`: la causa más relevante ('not_configured' —sin clave o
 * clave rechazada—, 'quota', 'timeout' o 'unavailable') y el detalle por modelo.
 */
export async function callGemini(promptText, {
  timeoutMs = DEFAULT_TIMEOUT_MS,
  temperature,
  systemInstruction,
  json = false,
  models = getGeminiModels(),
  maxModels = models.length,
  apiKey = process.env.GEMINI_API_KEY,
  fetchImpl = fetch,
  now = Date.now,
} = {}) {
  if (!apiKey) return { failure: 'not_configured', failures: [] };

  const body = { contents: [{ parts: [{ text: promptText }] }] };
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
  // `json: true` pide JSON válido directamente (menos respuestas con ```json o texto de más).
  const generationConfig = {
    ...(typeof temperature === 'number' ? { temperature } : {}),
    ...(json ? { responseMimeType: 'application/json' } : {}),
  };
  if (Object.keys(generationConfig).length) body.generationConfig = generationConfig;

  const failures = [];
  const reasons = new Set();

  for (const model of models.slice(0, maxModels)) {
    const pausedUntil = cooldowns.get(model);
    if (pausedUntil && pausedUntil > now()) {
      failures.push({ model, status: 429, retryAfterSeconds: Math.ceil((pausedUntil - now()) / 1000) });
      reasons.add('quota');
      continue;
    }

    try {
      const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        // La clave va en el header, no en la URL: una URL con la clave termina en logs y proxies.
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
      });

      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) return { text, model };
        console.warn(`[GEMINI ADAPTER] El modelo ${model} respondió sin texto.`);
        failures.push({ model, status: res.status });
        reasons.add('unavailable');
        continue;
      }

      const failure = await readFailure(res);
      console.warn(`[GEMINI ADAPTER] El modelo ${model} respondió ${res.status}: ${failure.message}`);
      if (res.status === 429) {
        const wait = failure.retryAfterSeconds ?? DEFAULT_QUOTA_PAUSE_SECONDS;
        cooldowns.set(model, now() + wait * 1000);
        failures.push({ model, status: 429, retryAfterSeconds: wait });
        reasons.add('quota');
      } else {
        failures.push({ model, status: res.status });
        reasons.add([401, 403].includes(res.status) || INVALID_KEY.test(failure.message) ? 'not_configured' : 'unavailable');
      }
    } catch (err) {
      console.warn(`[GEMINI ADAPTER] Fallo en modelo ${model}:`, err.message);
      failures.push({ model, status: null });
      reasons.add(err.name === 'TimeoutError' ? 'timeout' : 'unavailable');
    }
  }

  return { failure: FAILURE_PRIORITY.find((reason) => reasons.has(reason)) ?? 'unavailable', failures };
}

/**
 * Versión simple: solo el texto, o null si falló (la usan los flujos con fallback local). Con
 * `throwOnFailure` lanza GeminiUnavailableError, que indica si el motivo fue la cuota agotada y en
 * cuántos segundos se renueva. Sin clave configurada devuelve null en ambos casos.
 */
// `meta` (opcional) es un objeto donde se deja el modelo que respondió, para quien necesite trazabilidad.
export async function executeGeminiPrompt(promptText, { throwOnFailure = false, meta, ...options } = {}) {
  const result = await callGemini(promptText, options);
  if (result.text) {
    if (meta) meta.model = result.model ?? null;
    return result.text;
  }
  const notConfigured = result.failure === 'not_configured' && result.failures.length === 0;
  if (!throwOnFailure || notConfigured) return null;

  const quotaExhausted = result.failures.length > 0 && result.failures.every((failure) => failure.status === 429);
  throw new GeminiUnavailableError({
    quotaExhausted,
    retryAfterSeconds: quotaExhausted ? Math.min(...result.failures.map((failure) => failure.retryAfterSeconds)) : null,
    failures: result.failures,
  });
}

/**
 * Parsea respuestas JSON devueltas por Gemini de forma segura
 */
export function parseGeminiJsonResponse(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // El modelo a veces deja una coma antes de } o ]. Es el único arreglo que se intenta; lo que se lea se valida después igual.
    try {
      return JSON.parse(cleaned.replace(/,(\s*[}\]])/g, '$1'));
    } catch {
      console.warn('[GEMINI ADAPTER] La respuesta no contiene JSON válido.');
      return null;
    }
  }
}
