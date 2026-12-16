/**
 * Gemini simulado para las pruebas de generación de bancos. Hace de generador y de revisor independiente.
 * Las preguntas de cada llamada llevan vocabulario propio (según `tag`), para que dos variantes no se parezcan
 * (los controles de calidad rechazan escenarios repetidos).
 */
const LETTERS = ['A', 'B', 'C', 'D'];

export const questionsFor = (skillId, tag) => Array.from({ length: 3 }, (_, index) => {
  // Sin separadores dentro de cada palabra: así cada variante tiene vocabulario propio.
  const words = Array.from({ length: 8 }, (_unused, k) => `termino${String(tag).replace(/[^a-z0-9]/gi, '')}${'abcdefgh'[k]}${index}`).join(' ');
  return {
    question: `Escenario ${skillId} ${words}: en tu turno aparece una situación con restricciones de recursos. ¿Qué haces primero?`,
    options: [`Opción A ${tag}${index}`, `Opción B ${tag}${index}`, `Opción C ${tag}${index}`, `Opción D ${tag}${index}`],
    correct_index: index % 4, rationale: 'Es la mejor porque prioriza lo importante y evita el error común.', facet: `faceta ${index}`,
    difficulty: ['basica', 'intermedia', 'avanzada'][index],
  };
});

export const isVerifyPrompt = (prompt) => prompt.startsWith('Eres revisor de exámenes');

/** Los elementos que el prompt de verificación manda al revisor (id, pregunta, opciones). */
export const verifyItems = (prompt) => {
  const start = prompt.indexOf('): [') + 3;
  const end = prompt.indexOf('\n\nResponde');
  return JSON.parse(prompt.slice(start, end));
};

/**
 * Revisor fiel: elige la opción que las preguntas simuladas marcan como correcta (índice = posición de la pregunta % 4).
 * `wrongIds` hace que se equivoque en esas preguntas y `spelling` le hace reportar errores de ortografía en ellas.
 */
export const judge = (prompt, { wrongIds = [], spelling = {} } = {}) => JSON.stringify({
  results: verifyItems(prompt).map((item) => {
    const position = Number(item.id.split(':')[1]);
    const right = position % 4;
    return { id: item.id, mejor: LETTERS[wrongIds.includes(item.id) ? (right + 1) % 4 : right], ortografia: spelling[item.id] ?? [] };
  }),
});

export const skillIdsIn = (prompt) => [...prompt.matchAll(/skill_id: (sk-\d)/g)].map((match) => match[1]);
