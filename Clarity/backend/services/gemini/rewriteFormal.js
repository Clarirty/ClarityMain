import { callGemini } from './geminiClient.js';
import { REWRITE_SYSTEM_INSTRUCTION, buildRewritePrompt } from './prompts/rewriteFormal.js';

const MAX_GROWTH = 1.6;

/**
 * Reescribe una respuesta de empresa en tono formal y objetivo.
 * A diferencia del resto del adaptador, NO tiene fallback inventado: si la IA
 * no responde devuelve `{ ok: false, reason }` con la causa de `callGemini`, y si
 * el texto no tiene contenido útil, `reason: 'insufficient'`.
 */
export async function rewriteFormalObjective(text, { question, guidance } = {}) {
  const { text: raw, failure } = await callGemini(buildRewritePrompt(text, { question, guidance }), {
    timeoutMs: 20_000,
    temperature: 0.2,
    systemInstruction: REWRITE_SYSTEM_INSTRUCTION
  });

  if (failure) return { ok: false, reason: failure };

  // Limpieza defensiva: a veces el modelo envuelve la salida en comillas, etiquetas o bloques de código.
  const rewritten = raw
    .replace(/<\/?texto>/gi, '')
    .replace(/```\w*/g, '')
    .trim()
    .replace(/^["“«]\s*([\s\S]*?)\s*["”»]$/, '$1')
    .trim();
  if (!rewritten || /^INSUFICIENTE\.?$/i.test(rewritten)) return { ok: false, reason: 'insufficient' };
  // El prompt pide no pasar del 130 % del original: algo mucho más largo no es una
  // reescritura (por ejemplo, el modelo siguió una instrucción metida en el texto).
  if (rewritten.length > text.length * MAX_GROWTH + 200) return { ok: false, reason: 'invalid_output' };
  return { ok: true, text: rewritten };
}
