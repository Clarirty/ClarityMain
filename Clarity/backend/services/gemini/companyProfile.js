import { companyProfileSchema } from '../../validations/companyProfile.js';
import { CONTEXT_QUESTIONS } from '../../validations/companyContext.js';
import { callGemini, parseGeminiJsonResponse } from './geminiClient.js';
import { COMPANY_PROFILE_SYSTEM_INSTRUCTION, buildCompanyProfilePrompt } from './prompts/companyProfile.js';

/**
 * Extrae el perfil estructurado de la empresa a partir de las respuestas
 * finales del cuestionario. Sin fallback inventado: si la IA no responde o la
 * respuesta no es usable devuelve `{ ok: false }` y la pantalla muestra las
 * respuestas tal cual.
 *
 * @param {Record<string, { final: string }>} answers
 */
export async function generateCompanyProfile(answers) {
  const entries = CONTEXT_QUESTIONS.map(({ key, label }) => ({ label, text: answers?.[key]?.final ?? '' })).filter((e) => e.text);
  if (entries.length === 0) return { ok: false };

  const { text, failure } = await callGemini(buildCompanyProfilePrompt(entries), {
    json: true,
    timeoutMs: 30_000,
    temperature: 0.1,
    systemInstruction: COMPANY_PROFILE_SYSTEM_INSTRUCTION,
  });
  if (failure) return { ok: false };

  const parsed = parseGeminiJsonResponse(text);
  if (!parsed || typeof parsed !== 'object') return { ok: false };

  return { ok: true, profile: companyProfileSchema.parse(parsed) };
}
