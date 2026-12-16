const MAX_LENGTH = 120;

/**
 * Deja un valor listo para ir como DATO dentro de un prompt: una sola línea de
 * texto plano, sin comillas ni etiquetas y acotada. Así un cargo o un nombre de
 * habilidad no puede cerrar el dato, abrir líneas nuevas ni imitar una instrucción.
 */
export function asPromptData(value, maxLength = MAX_LENGTH) {
  return String(value ?? '')
    .replace(/[\p{Cc}<>"`]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
