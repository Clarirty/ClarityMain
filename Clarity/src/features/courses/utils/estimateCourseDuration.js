const READING_WORDS_PER_MINUTE = 200;
// Los videos solo guardan su enlace, no su duración real.
const MINUTES_PER_VIDEO = 10;
const MINUTES_PER_QUESTION = 1;

function plainText(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z]+;/gi, ' ');
}

function countWords(html) {
  return plainText(html).trim().split(/\s+/).filter(Boolean).length;
}

export function estimateBlockMinutes(block) {
  if (block?.type === 'rich_text') {
    const words = countWords(block.data?.text);
    return words ? words / READING_WORDS_PER_MINUTE : 0;
  }
  if (block?.type === 'video') return block.data?.url ? MINUTES_PER_VIDEO : 0;
  if (block?.type === 'quiz') {
    const answered = (block.data?.questions || []).filter(question => question.question?.trim()).length;
    return answered * MINUTES_PER_QUESTION;
  }
  return 0;
}

/** Duración total en horas, redondeada a medias horas (mínimo 0,5 si hay contenido). */
export function estimateCourseHours(blocks = []) {
  const minutes = blocks.reduce((total, block) => total + estimateBlockMinutes(block), 0);
  if (minutes <= 0) return 0;
  return Math.max(0.5, Math.round((minutes / 60) * 2) / 2);
}

export function formatCourseHours(hours) {
  if (!hours) return 'Se calcula al agregar contenido';
  return `${String(hours).replace('.', ',')} ${hours === 1 ? 'hora' : 'horas'}`;
}
