import { supabase } from '../config/supabase.js';
import { statusError } from '../utils/httpErrors.js';
import { courseContentVersion } from './courses/courseContentVersion.js';

/**
 * Avance de un curso, registrado y verificado por el servidor (antes lo declaraba el navegador).
 *
 *  - Cada bloque completado queda en `learning_block_completions`; el curso se marca completado solo cuando
 *    todos sus bloques están ahí.
 *  - Los quizzes se califican aquí (`learning_quiz_attempts`): un bloque de quiz solo se completa con un
 *    intento aprobado, y los intentos tienen tope por hora.
 *  - Para completar un bloque tiene que haber pasado un tiempo mínimo razonable desde el bloque anterior
 *    (o desde la inscripción): frena a quien intenta cerrar un curso de golpe con un script.
 *
 * Lo que NO se puede verificar desde el servidor: que la persona haya visto de verdad un video o leído un
 * texto (eso lo reporta su navegador). El tiempo mínimo hace que falsificarlo cueste tiempo, no que sea imposible.
 */
export const QUIZ_PASS_PERCENT = 70;
export const MAX_QUIZ_ATTEMPTS_PER_HOUR = 5;
export const MAX_QUIZ_ATTEMPTS_PER_DAY = 15;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const READING_WORDS_PER_MINUTE = 200;
const READING_SHARE = 0.25; // se exige la cuarta parte del tiempo estimado de lectura
const MAX_REQUIRED_SECONDS = 120;
const MIN_REQUIRED_SECONDS = 2;
const VIDEO_REQUIRED_SECONDS = 20;

const wordCount = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/gi, ' ').trim().split(/\s+/).filter(Boolean).length;

/** Segundos mínimos que debe pasar antes de poder completar un bloque. */
export function minimumSecondsFor(block) {
  if (block?.type === 'rich_text') {
    const readingSeconds = (wordCount(block.data?.text) / READING_WORDS_PER_MINUTE) * 60;
    return Math.min(MAX_REQUIRED_SECONDS, Math.max(MIN_REQUIRED_SECONDS, Math.round(readingSeconds * READING_SHARE)));
  }
  if (block?.type === 'video') return VIDEO_REQUIRED_SECONDS;
  return MIN_REQUIRED_SECONDS;
}

/** Bloques en el orden en que se ven y la clave de cada uno (su id, o su posición si no tiene). */
export function keyedBlocks(course) {
  const blocks = Array.isArray(course?.content_blocks) ? course.content_blocks : [];
  return [...blocks].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)).map((block, index) => ({ key: String(block?.id ?? index), block }));
}

/**
 * Lo mínimo de cada bloque para validar un avance, sin los textos ni los videos (que pesan decenas de KB por
 * curso): su tipo, los segundos que se exigen y, en un quiz, cuántas opciones y cuál es la correcta.
 */
export function slimBlocks(course) {
  return keyedBlocks(course).map(({ key, block }) => ({
    key,
    block: block.type === 'quiz'
      ? { type: 'quiz', questions: (Array.isArray(block.data?.questions) ? block.data.questions : []).map(question => ({ optionCount: (question.options || []).length, correctIndex: question.correctIndex })) }
      : { type: block.type, minSeconds: minimumSecondsFor(block) },
  }));
}

// Los bloques de un curso se piden una vez por minuto y no en cada clic: leer el contenido completo (decenas o
// cientos de KB) para validar un módulo era lo más caro del avance. Guardar o borrar un curso la descarta al
// instante (courseContentVersion); el minuto solo cubre otra instancia del servidor.
const COURSE_BLOCKS_TTL_MS = 60_000;

const unwrap = ({ data, error, count }) => {
  if (error) throw error;
  return { data, count };
};

export function createLearningProgressService(db = supabase, { now = Date.now } = {}) {
  const cached = new Map();
  const courseBlocks = {
    async get(courseId) {
      const version = courseContentVersion(courseId);
      const hit = cached.get(courseId);
      if (hit && hit.version === version && Date.now() - hit.at < COURSE_BLOCKS_TTL_MS) return hit.value;
      const { data } = unwrap(await db.from('courses').select('content_blocks').eq('id', courseId).maybeSingle());
      const value = slimBlocks(data);
      cached.set(courseId, { value, version, at: Date.now() });
      return value;
    },
  };

  /**
   * La inscripción con sus bloques ya completados en UNA consulta. Los bloques del curso (lo pesado) solo se
   * piden cuando hace falta validar un bloque, y de la memoria corta si ya se pidieron; recordar la posición
   * no los necesita.
   */
  async function loadEnrollment(actor, enrollmentId, { withContent = true } = {}) {
    const columns = 'id,course_id,status,created_at,progress,learning_block_completions(block_id,completed_at)';
    const { data } = unwrap(await db.from('learning_enrollments').select(columns)
      .eq('id', enrollmentId).eq('user_id', actor.id).eq('company_id', actor.company_id).maybeSingle());
    if (!data) throw statusError(404, 'ENROLLMENT_NOT_FOUND', 'No encontramos tu inscripción a este curso.');
    return { enrollment: data, completions: data.learning_block_completions || [], blocks: withContent ? await courseBlocks.get(data.course_id) : [] };
  }

  const findBlock = (blocks, blockId) => {
    const found = blocks.find(item => item.key === String(blockId));
    if (!found) throw statusError(404, 'BLOCK_NOT_FOUND', 'Ese módulo ya no está en el curso.');
    return found;
  };
  const firstIncompleteIndex = (blocks, completions) => {
    const done = new Set(completions.map(item => item.block_id));
    return blocks.findIndex(item => !done.has(item.key));
  };
  const lockedBlock = () => statusError(409, 'BLOCK_LOCKED', 'Completa el módulo anterior para desbloquear este.');

  async function writeProgress(actor, enrollment, completedIds, lastBlockId, complete) {
    const { data } = unwrap(await db.rpc('save_learning_progress', {
      p_enrollment_id: enrollment.id, p_user_id: actor.id, p_company_id: actor.company_id,
      p_progress: { completed_block_ids: completedIds, last_block_id: lastBlockId }, p_complete: complete,
    }));
    return data;
  }

  /**
   * Marca un bloque como completado si cumple las reglas; repetirlo no cambia nada. `nextBlockId` (opcional) es
   * el módulo al que pasa la persona: se recuerda en la misma escritura, sin otra llamada.
   */
  async function completeBlock(actor, enrollmentId, blockId, nextBlockId = null) {
    const { enrollment, completions, blocks } = await loadEnrollment(actor, enrollmentId);
    const { key, block } = findBlock(blocks, blockId);
    if (enrollment.status === 'completed' || completions.some(item => item.block_id === key)) {
      return { id: enrollment.id, status: enrollment.status, progress: enrollment.progress };
    }
    if (blocks.findIndex(item => item.key === key) !== firstIncompleteIndex(blocks, completions)) throw lockedBlock();

    if (block.type === 'quiz') {
      const { data: passed } = unwrap(await db.from('learning_quiz_attempts').select('id').eq('enrollment_id', enrollment.id).eq('block_id', key).eq('passed', true).limit(1));
      if (!passed?.length) throw statusError(409, 'QUIZ_NOT_PASSED', `Aprueba la evaluación de este módulo (${QUIZ_PASS_PERCENT} % o más) para continuar.`);
    } else {
      const since = completions.reduce((latest, item) => Math.max(latest, Date.parse(item.completed_at)), Date.parse(enrollment.created_at));
      const waitSeconds = Math.ceil(block.minSeconds - (now() - since) / 1000);
      if (waitSeconds > 0) throw statusError(429, 'BLOCK_TOO_FAST', `Dedica un momento más a este módulo antes de continuar (unos ${waitSeconds} segundos).`);
    }

    unwrap(await db.from('learning_block_completions').upsert({ enrollment_id: enrollment.id, block_id: key, completed_at: new Date(now()).toISOString() }, { onConflict: 'enrollment_id,block_id', ignoreDuplicates: true }));
    const done = new Set([...completions.map(item => item.block_id), key]);
    const completedIds = blocks.map(item => item.key).filter(item => done.has(item));
    const next = nextBlockId === null ? null : blocks.findIndex(item => item.key === String(nextBlockId));
    const nextUnlocked = firstIncompleteIndex(blocks, completedIds.map(block_id => ({ block_id })));
    const safeNext = next !== null && next >= 0 && (nextUnlocked < 0 || next <= nextUnlocked) ? blocks[next].key : null;
    const previousPosition = blocks.findIndex(item => item.key === enrollment.progress?.last_block_id);
    const safePrevious = previousPosition >= 0 && (nextUnlocked < 0 || previousPosition <= nextUnlocked) ? blocks[previousPosition].key : null;
    return writeProgress(actor, enrollment, completedIds, safeNext ?? safePrevious ?? key, completedIds.length === blocks.length);
  }

  /** Recuerda solo un módulo ya desbloqueado; no cuenta como avance. */
  async function savePosition(actor, enrollmentId, lastBlockId) {
    const { enrollment, completions, blocks } = await loadEnrollment(actor, enrollmentId);
    const key = lastBlockId === null ? null : String(lastBlockId);
    if (key !== null) {
      const index = blocks.findIndex(item => item.key === key);
      if (index < 0) throw statusError(404, 'BLOCK_NOT_FOUND', 'Ese módulo ya no está en el curso.');
      const firstIncomplete = firstIncompleteIndex(blocks, completions);
      if (firstIncomplete >= 0 && index > firstIncomplete) throw lockedBlock();
    }
    const completedIds = [...completions].sort((a, b) => Date.parse(a.completed_at) - Date.parse(b.completed_at)).map(item => item.block_id);
    return writeProgress(actor, enrollment, completedIds, key, false);
  }

  /** Califica un intento de quiz. No revela las respuestas correctas; qué preguntas acertó solo se muestra al aprobar. */
  async function submitQuiz(actor, enrollmentId, blockId, answers) {
    const { enrollment, blocks, completions } = await loadEnrollment(actor, enrollmentId);
    const { key, block } = findBlock(blocks, blockId);
    const firstIncomplete = firstIncompleteIndex(blocks, completions);
    if (firstIncomplete >= 0 && blocks.findIndex(item => item.key === key) > firstIncomplete) throw lockedBlock();
    const questions = block.type === 'quiz' ? block.questions : [];
    if (!questions.length) throw statusError(400, 'NOT_A_QUIZ', 'Este módulo no tiene una evaluación.');
    const valid = Array.isArray(answers) && answers.length === questions.length
      && answers.every((answer, index) => Number.isInteger(answer) && answer >= 0 && answer < questions[index].optionCount);
    if (!valid) throw statusError(400, 'INVALID_QUIZ_ANSWERS', 'Responde todas las preguntas de la evaluación.');

    const results = answers.map((answer, index) => answer === questions[index].correctIndex);
    const correct = results.filter(Boolean).length;
    const percentage = Math.round((correct / questions.length) * 100);
    const passed = percentage >= QUIZ_PASS_PERCENT;
    // La base cuenta los intentos y registra este en un solo paso (función del 0030, con la inscripción bloqueada):
    // contarlos aquí y luego insertar dejaba pasar el tope a peticiones simultáneas.
    const { data: outcome } = unwrap(await db.rpc('record_learning_quiz_attempt', {
      p_enrollment_id: enrollment.id, p_block_id: key, p_answers: answers, p_correct: correct, p_total: questions.length, p_passed: passed,
      p_max_per_hour: MAX_QUIZ_ATTEMPTS_PER_HOUR, p_max_per_day: MAX_QUIZ_ATTEMPTS_PER_DAY,
    }));
    if (outcome === 'HOUR_LIMIT') throw statusError(429, 'QUIZ_ATTEMPTS_EXCEEDED', 'Hiciste varios intentos seguidos. Repasa el módulo y vuelve a intentarlo en un rato.');
    if (outcome === 'DAY_LIMIT') throw statusError(429, 'QUIZ_ATTEMPTS_EXCEEDED', 'Llegaste al límite de intentos de esta evaluación por hoy. Repasa el módulo y vuelve mañana.');
    // Al no aprobar solo se dice eso: ni cuántas acertó ni cuáles. Con intentos repetidos, cualquiera de los dos datos
    // permitiría deducir la clave cambiando una respuesta por intento. Al aprobar ya no hay nada que proteger.
    if (!passed) return { total: questions.length, passed: false, results: null };
    return { correct, total: questions.length, percentage, passed: true, results };
  }

  return { completeBlock, savePosition, submitQuiz };
}
