/**
 * Funciones de IA del Laboratorio. Los prompts viven en prompts/laboratory.js, el envío a Gemini
 * en geminiClient.js; acá solo se orquesta y se valida la respuesta del modelo. Las funciones del
 * cliente se reexportan para quien ya importaba este módulo.
 */
import { asPromptData } from '../../utils/promptData.js';
import { executeGeminiPrompt, parseGeminiJsonResponse } from './geminiClient.js';
import { buildResolveSkillsPrompt } from './prompts/laboratory.js';

export { GeminiUnavailableError, executeGeminiPrompt, getGeminiModels, parseGeminiJsonResponse, resetGeminiCooldowns } from './geminiClient.js';

const LAB_AI_OPTIONS = { json: true, timeoutMs: 30_000 };

/**
 * Determina la tipología de una habilidad para ajustar los prompts
 */
export function determineSkillType(skillName, categoryName, subcategoryName) {
  const text = `${skillName} ${categoryName} ${subcategoryName}`.toLowerCase();
  // Palabras completas: "erp" no debe encenderse con "interpersonal" ni "git" con "digitales".
  const hasWord = (keyword) => new RegExp(`(^|[^a-z0-9])${keyword}([^a-z0-9]|$)`).test(text);

  const toolKeywords = [
    'excel', 'python', 'sql', 'javascript', 'react', 'git', 'power bi', 'tableau',
    'css', 'html', 'figma', 'word', 'powerpoint', 'autocad', 'sap', 'crm', 'erp',
  ];

  const methodKeywords = ['scrum', 'agile', 'kanban', 'design thinking', 'lean', 'kaizen', 'okr', 'pmi', 'itil'];

  if (toolKeywords.some(hasWord)) return 'tool';
  if (methodKeywords.some(hasWord)) return 'methodology';
  if (/t[eé]cnic/.test(String(categoryName).toLowerCase())) return 'tool';
  return 'soft_or_cognitive';
}

/** Resuelve qué habilidades corresponden a un cargo. Devuelve null si la IA no respondió algo usable. */
export async function resolveJobSkillsWithGemini(jobTitle, availableSkills) {
  const rawText = await executeGeminiPrompt(buildResolveSkillsPrompt(jobTitle, availableSkills), LAB_AI_OPTIONS);
  const parsed = parseGeminiJsonResponse(rawText);

  if (!Array.isArray(parsed?.selectedSkillIds)) return null;

  // Solo ID que existen de verdad: el modelo a veces inventa alguno.
  const knownIds = new Set(availableSkills.map((s) => s.id));
  return {
    selectedIds: parsed.selectedSkillIds.filter((id) => knownIds.has(id)),
    newSkillNames: Array.isArray(parsed.newSkillsToCreate)
      ? [...new Set(parsed.newSkillsToCreate.filter((name) => typeof name === 'string').map((name) => asPromptData(name)).filter(Boolean))]
      : [],
  };
}
