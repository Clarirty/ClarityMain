import { marked } from 'marked';
import { sanitizeRichHtml } from '../../utils/sanitizeRichHtml.js';

/**
 * Carga masiva de cursos desde Markdown: cada archivo es UN curso, con todos
 * sus módulos (para cargar varios cursos se suben varios archivos).
 *
 *   # Título del curso                 ← la primera línea con contenido; una sola vez
 *   descripción: …                     ← datos del curso (antes del primer módulo)
 *   competencias: Excel Básico, Jira   ← de 1 a 3, como están en la taxonomía
 *   horas: 2                           ← opcional
 *
 *   ## Título del módulo               ← módulo de lectura (Markdown normal)
 *   ## Video: Título                   ← módulo de video: la primera línea es la URL
 *   ## Quiz: Título                    ← mini prueba:
 *   1. ¿Pregunta?
 *      - [ ] opción
 *      - [x] opción correcta (exactamente una por pregunta)
 *
 * Los comentarios HTML (<!-- … -->) se ignoran, para poder dejar instrucciones
 * en la plantilla. Este módulo no toca la base: solo convierte el texto en el
 * curso y dice, con número de línea, qué está mal.
 */

export const IMPORT_LIMITS = {
  titleMax: 100,
  descriptionMax: 300,
  competenciesMax: 3,
  modulesMax: 150,
  moduleTitleMax: 300,
  questionsMax: 100,
  questionMax: 5000,
  optionsMin: 2,
  optionsMax: 10,
  optionMax: 2000,
  hoursMax: 10000,
};

const META_KEYS = {
  descripcion: 'description', 'descripción': 'description', description: 'description',
  competencias: 'competencies', competencia: 'competencies', competencies: 'competencies',
  horas: 'hours', duracion: 'hours', 'duración': 'hours', hours: 'hours',
};

const COURSE_HEADING = /^#\s+(.*)$/;
const MODULE_HEADING = /^##\s+(.*)$/;
const FENCE = /^\s*(```|~~~)/;
const META_LINE = /^([\p{L}]+)\s*:\s*(.*)$/u;
const QUESTION = /^\s*\d+[.)]\s+(.*)$/;
const OPTION = /^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/;

/** Quita los comentarios HTML pero conserva los saltos de línea, para que los números de línea sigan siendo los del archivo. */
function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ''));
}

/** Divide un archivo en líneas numeradas, sin tomar como encabezado lo que está dentro de un bloque de código. */
function numberedLines(text) {
  let inFence = false;
  return stripComments(text.replace(/^\uFEFF/, '')).split(/\r?\n/).map((raw, index) => {
    const fence = FENCE.test(raw);
    const line = { text: raw, number: index + 1, code: inFence || fence };
    if (fence) inFence = !inFence;
    return line;
  });
}

const issue = (line, message) => ({ line, message });

function parseQuiz(module, errors) {
  const questions = [];
  let current = null;
  for (const line of module.body) {
    if (!line.text.trim()) continue;
    const question = QUESTION.exec(line.text);
    const option = OPTION.exec(line.text);
    if (question) {
      current = { question: question[1].trim(), options: [], correct: [], line: line.number };
      questions.push(current);
    } else if (option && current) {
      current.options.push(option[2].trim());
      if (option[1].toLowerCase() === 'x') current.correct.push(current.options.length - 1);
    } else if (current && !current.options.length) {
      current.question += `\n${line.text.trim()}`;
    } else {
      errors.push(issue(line.number, 'En un quiz solo van preguntas numeradas ("1. …") y opciones ("- [ ] …" o "- [x] …").'));
    }
  }
  if (!questions.length) errors.push(issue(module.line, `El quiz "${module.title}" no tiene preguntas.`));
  if (questions.length > IMPORT_LIMITS.questionsMax) errors.push(issue(module.line, `El quiz "${module.title}" tiene más de ${IMPORT_LIMITS.questionsMax} preguntas.`));
  for (const [index, item] of questions.entries()) {
    const label = `La pregunta ${index + 1} del quiz "${module.title}"`;
    if (item.question.length > IMPORT_LIMITS.questionMax) errors.push(issue(item.line, `${label} es demasiado larga.`));
    if (item.options.length < IMPORT_LIMITS.optionsMin) errors.push(issue(item.line, `${label} necesita al menos ${IMPORT_LIMITS.optionsMin} opciones.`));
    if (item.options.length > IMPORT_LIMITS.optionsMax) errors.push(issue(item.line, `${label} tiene más de ${IMPORT_LIMITS.optionsMax} opciones.`));
    if (item.options.some(option => !option)) errors.push(issue(item.line, `${label} tiene una opción vacía.`));
    if (item.options.some(option => option.length > IMPORT_LIMITS.optionMax)) errors.push(issue(item.line, `${label} tiene una opción demasiado larga.`));
    if (item.correct.length !== 1) errors.push(issue(item.line, `${label} debe tener exactamente una respuesta correcta marcada con [x] (tiene ${item.correct.length}).`));
  }
  return { type: 'quiz', title: module.title, data: { questions: questions.map(item => ({ question: item.question, options: item.options, correctIndex: item.correct[0] ?? 0 })) } };
}

function parseVideo(module, errors) {
  const lines = module.body.filter(line => line.text.trim());
  const url = lines[0]?.text.trim() || '';
  let valid = false;
  try { valid = ['https:', 'http:'].includes(new URL(url).protocol); } catch { valid = false; }
  if (!valid) errors.push(issue(lines[0]?.number ?? module.line, `El video "${module.title}" necesita una URL (https://…) en su primera línea.`));
  if (lines.length > 1) errors.push(issue(lines[1].number, `El video "${module.title}" solo admite la URL; el texto va en un módulo de lectura aparte.`));
  return { type: 'video', title: module.title, data: { url } };
}

function parseReading(module, errors) {
  const markdown = module.body.map(line => line.text).join('\n').trim();
  if (!markdown) errors.push(issue(module.line, `El módulo "${module.title}" está vacío.`));
  return { type: 'rich_text', title: module.title, data: { text: sanitizeRichHtml(marked.parse(markdown, { async: false, gfm: true })) } };
}

function toBlock(module, errors) {
  const kind = /^(quiz|video)\s*:\s*(.*)$/i.exec(module.heading);
  const title = (kind ? kind[2] : module.heading).trim();
  if (!title) errors.push(issue(module.line, 'Un módulo necesita título después de "##".'));
  if (title.length > IMPORT_LIMITS.moduleTitleMax) errors.push(issue(module.line, `El título del módulo es demasiado largo (máximo ${IMPORT_LIMITS.moduleTitleMax} caracteres).`));
  const withTitle = { ...module, title };
  if (kind?.[1].toLowerCase() === 'quiz') return parseQuiz(withTitle, errors);
  if (kind?.[1].toLowerCase() === 'video') return parseVideo(withTitle, errors);
  return parseReading(withTitle, errors);
}

function readMeta(course, line, errors) {
  const match = META_LINE.exec(line.text.trim());
  const key = match && META_KEYS[match[1].toLocaleLowerCase('es')];
  if (!key) {
    errors.push(issue(line.number, 'Antes del primer módulo solo van "descripción:", "competencias:" y "horas:". El contenido empieza con "## Título del módulo".'));
    return;
  }
  const value = match[2].trim();
  if (key === 'description') course.description = value;
  if (key === 'competencies') course.competencies = value.split(',').map(item => item.trim()).filter(Boolean);
  if (key === 'hours') {
    const hours = Number(value.replace(',', '.'));
    if (!Number.isFinite(hours) || hours < 0 || hours > IMPORT_LIMITS.hoursMax) errors.push(issue(line.number, `Las horas deben ser un número entre 0 y ${IMPORT_LIMITS.hoursMax}.`));
    else course.duration_hours = hours;
  }
}

function finishCourse(draft) {
  const errors = [...draft.errors];
  const course = { title: draft.title, description: '', competencies: [], duration_hours: 0 };
  for (const line of draft.meta) readMeta(course, line, errors);
  const content_blocks = draft.modules.map((module, index) => ({ id: `md-${index + 1}`, order: index + 1, ...toBlock(module, errors) }));

  if (!course.title) errors.push(issue(draft.line, 'El curso necesita un título después de "#".'));
  if (course.title.length > IMPORT_LIMITS.titleMax) errors.push(issue(draft.line, `El título tiene ${course.title.length} caracteres; el máximo es ${IMPORT_LIMITS.titleMax}.`));
  if (!course.description) errors.push(issue(draft.line, 'Falta la línea "descripción: …".'));
  if (course.description.length > IMPORT_LIMITS.descriptionMax) errors.push(issue(draft.line, `La descripción tiene ${course.description.length} caracteres; el máximo es ${IMPORT_LIMITS.descriptionMax}.`));
  if (!course.competencies.length) errors.push(issue(draft.line, 'Falta la línea "competencias: …" (de 1 a 3, separadas por comas).'));
  if (course.competencies.length > IMPORT_LIMITS.competenciesMax) errors.push(issue(draft.line, `Un curso admite hasta ${IMPORT_LIMITS.competenciesMax} competencias.`));
  if (!content_blocks.length) errors.push(issue(draft.line, 'El curso no tiene módulos: agrega al menos un "## Título del módulo".'));
  if (content_blocks.length > IMPORT_LIMITS.modulesMax) errors.push(issue(draft.line, `El curso tiene ${content_blocks.length} módulos; el máximo es ${IMPORT_LIMITS.modulesMax}.`));

  return { line: draft.line, ...course, content_blocks, errors: errors.sort((a, b) => a.line - b.line) };
}

/**
 * Convierte un archivo Markdown en un curso. Devuelve el curso (con todos sus
 * errores, también los del archivo) o `null` si el archivo no trae ninguno.
 *
 * @returns {{ line, title, description, competencies, duration_hours, content_blocks, errors: Array<{ line, message }> } | null}
 */
export function parseCourseMarkdown(text) {
  const errors = [];
  let course = null;
  let module = null;

  for (const line of numberedLines(String(text ?? ''))) {
    const courseHeading = !line.code && COURSE_HEADING.exec(line.text);
    const moduleHeading = !line.code && MODULE_HEADING.exec(line.text);
    if (courseHeading && course) {
      // Un segundo curso en el mismo archivo bloquea la carga: nada de lo que sigue se mezcla con el primero.
      errors.push(issue(line.number, `Cada archivo es un solo curso y este ya empezó en la línea ${course.line}. Pon "${courseHeading[1].trim()}" en otro archivo .md (para subtítulos dentro de un módulo usa "###").`));
      break;
    } else if (courseHeading) {
      course = { title: courseHeading[1].trim(), line: line.number, meta: [], modules: [], errors };
      module = null;
    } else if (moduleHeading) {
      if (!course) { errors.push(issue(line.number, 'El archivo debe empezar con "# Título del curso" antes del primer módulo.')); continue; }
      module = { heading: moduleHeading[1].trim(), line: line.number, body: [] };
      course.modules.push(module);
    } else if (module) {
      module.body.push(line);
    } else if (line.text.trim()) {
      if (course) course.meta.push(line);
      else errors.push(issue(line.number, 'El archivo debe empezar con "# Título del curso": hay texto antes del título.'));
    }
  }

  if (!course) {
    if (!errors.length) errors.push(issue(1, 'El archivo no tiene curso: la primera línea debe ser "# Título del curso".'));
    return { line: 1, title: '', description: '', competencies: [], duration_hours: 0, content_blocks: [], errors };
  }
  return finishCourse(course);
}
