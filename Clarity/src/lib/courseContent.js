import { sanitizeRichHtml } from './sanitizeHtml';

// Un solo saneador para todo el HTML de cursos (el de sanitizeHtml.js: lista de etiquetas, atributos,
// estilos y esquemas permitidos). En lectura se quita contenteditable.
export const sanitizeLessonHtml = html => sanitizeRichHtml(html);

// Las listas de cursos traen `lesson_count` y no el contenido; el contenido completo llega al abrir el curso.
// Sin contenido en la respuesta, `content_blocks` se deja sin definir (no como lista vacía) para poder distinguirlo.
export function sanitizeCourse(course) {
  if (!Array.isArray(course.content_blocks)) return course;
  return {
    ...course,
    content_blocks: course.content_blocks.map(block => block.type === 'rich_text' ? {
      ...block, data: { ...block.data, text: sanitizeLessonHtml(block.data?.text) },
    } : block),
  };
}

/** Cuántos bloques tiene un curso, venga de una lista (`lesson_count`) o con su contenido completo. */
export const lessonCount = course => course.lesson_count ?? (course.content_blocks || []).length;
