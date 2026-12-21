import { supabase } from '../config/supabase.js';
import { inBackground } from '../utils/background.js';
import { notifyCourseSubmitted } from './courseReviewEmailService.js';
import { listReviewEvents, logReviewEvent } from './courseReviewService.js';
import {
  EDITABLE_REVIEW_STATES,
  createCourse,
  deleteCourse,
  updateCourse,
  updateCourseContent,
} from './courseService.js';
import { hasIncompleteBlocks } from './coursePolicy.js';
import { uploadCourseImage } from './courses/courseImages.js';
import { COURSE_LIST_COLUMNS } from './courses/courseColumns.js';

/**
 * Cursos desde la vista del proveedor. Toda función recibe `scope`
 * (`req.provider`: providerId, providerRole, lmsUserId) y se apoya en
 * `courseService`, pero SIEMPRE después de comprobar que el curso es de
 * esa corporación — y, si es profesor, que lo creó él.
 *
 * Reglas:
 *  - Un curso solo se edita/borra mientras esté en borrador o rechazado.
 *    En revisión o aprobado queda bloqueado: si no, se podría cambiar el
 *    contenido después de que Clarity lo aprobó.
 *  - El proveedor nunca fija `status` (publicación) ni `review_status`:
 *    pasa a revisión con `submitForReview` y Clarity decide.
 *  - Un curso ajeno responde "no encontrado", no "prohibido": no se revela
 *    que existe.
 */
export class ProviderCourseError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EDITABLE_STATES = EDITABLE_REVIEW_STATES;
const NOT_FOUND = () => new ProviderCourseError(404, 'Curso no encontrado.');

const isOwner = (scope) => scope.providerRole === 'owner';

async function findOwnedCourse(scope, courseId, columns = 'id, provider_id, created_by, review_status, content_blocks, due_days') {
  const { data, error } = await supabase
    .from('course_catalog')
    .select(columns)
    .eq('id', courseId)
    .maybeSingle();

  if (error || !data) throw NOT_FOUND();
  if (data.provider_id !== scope.providerId) throw NOT_FOUND();
  if (!isOwner(scope) && data.created_by !== scope.lmsUserId) throw NOT_FOUND();
  return data;
}

async function findEditableCourse(scope, courseId) {
  const course = await findOwnedCourse(scope, courseId);
  if (!EDITABLE_STATES.includes(course.review_status)) {
    throw new ProviderCourseError(409, 'El curso está en revisión o ya fue aprobado, por eso no se puede modificar.');
  }
  return course;
}

export async function listProviderCourses(scope) {
  let query = supabase.from('course_catalog').select(COURSE_LIST_COLUMNS).eq('provider_id', scope.providerId);
  if (!isOwner(scope)) query = query.eq('created_by', scope.lmsUserId);

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Un curso con todo su contenido (la lista solo trae cuántos bloques tiene). */
export const getProviderCourse = (scope, courseId) => findOwnedCourse(scope, courseId, '*');

export function createProviderCourse(scope, body) {
  return createCourse(
    { ...body, status: 'draft' },
    { provider_id: scope.providerId, created_by: scope.lmsUserId, review_status: 'draft' }
  );
}

// La comprobación previa (findEditableCourse) da el mensaje claro; el alcance
// repite propiedad y estado dentro de la propia escritura, que es lo que evita
// pisar un curso que Clarity aprobó justo en medio.
const writeScope = (scope) => ({ providerId: scope.providerId, reviewStates: EDITABLE_STATES });

export async function updateProviderCourse(scope, courseId, body) {
  await findEditableCourse(scope, courseId);
  const { status: _ignored, ...allowed } = body;
  return updateCourse(courseId, allowed, writeScope(scope));
}

export async function updateProviderCourseContent(scope, courseId, contentBlocks) {
  await findEditableCourse(scope, courseId);
  return updateCourseContent(courseId, contentBlocks, writeScope(scope));
}

export async function submitProviderCourseForReview(scope, courseId, actor) {
  const course = await findEditableCourse(scope, courseId);
  if (!Array.isArray(course.content_blocks) || course.content_blocks.length === 0) {
    throw new ProviderCourseError(400, 'Agrega contenido al curso antes de enviarlo a revisión.');
  }
  // Un borrador puede tener bloques a medias; lo que llega a revisión, no (una lectura vacía o un quiz sin preguntas).
  if (hasIncompleteBlocks(course.content_blocks)) {
    throw new ProviderCourseError(400, 'Completa las lecturas, videos y preguntas antes de enviarlo a revisión. Puedes guardar el borrador mientras los preparas.');
  }
  // Como todo curso publicado, necesita plazo para completarlo (lo usan las empresas al asignarlo).
  if (!course.due_days) {
    throw new ProviderCourseError(400, 'Define el plazo para completar el curso (de 1 a 365 días) antes de enviarlo a revisión.');
  }

  const { data, error } = await supabase
    .from('courses')
    .update({ review_status: 'in_review', review_notes: null })
    .eq('id', courseId)
    .select()
    .single();
  if (error) throw error;

  await logReviewEvent(courseId, 'submitted', actor);

  // Aviso a Clarity, en segundo plano: el curso ya quedó en revisión aunque el correo tarde o falle.
  inBackground('provider-courses', async () => {
    const { data: provider } = await supabase.from('providers').select('name').eq('id', scope.providerId).maybeSingle();
    await notifyCourseSubmitted({
      courseTitle: data.title,
      providerName: provider?.name ?? 'Un proveedor',
      submittedBy: actor.name,
    });
  });

  return data;
}

/**
 * El proveedor retira de revisión un curso que envió por error o quiere seguir
 * editando. Vuelve a borrador. Si Clarity decide al mismo tiempo, gana quien
 * llegue primero: la actualización exige que siga `in_review`.
 */
export async function withdrawProviderCourseFromReview(scope, courseId, actor) {
  const course = await findOwnedCourse(scope, courseId);
  if (course.review_status !== 'in_review') {
    throw new ProviderCourseError(409, 'Este curso no está en revisión.');
  }

  const { data, error } = await supabase
    .from('courses')
    .update({ review_status: 'draft', review_claimed_by: null, review_claimed_at: null })
    .eq('id', courseId)
    .eq('review_status', 'in_review')
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ProviderCourseError(409, 'Clarity ya decidió sobre este curso.');

  await logReviewEvent(courseId, 'withdrawn', actor);
  return data;
}

/** "1.0" → "1.1"; si la versión no tiene ese formato, se le agrega un sufijo. */
function nextVersion(version) {
  const match = /^(\d+)\.(\d+)$/.exec(String(version ?? ''));
  return match ? `${match[1]}.${Number(match[2]) + 1}` : `${version || '1.0'}-2`;
}

/**
 * Un curso aprobado no se puede editar: para corregirlo se crea una versión
 * nueva (copia en borrador) que pasa otra vez por revisión. Cuando Clarity la
 * aprueba, la versión anterior se archiva. Solo puede haber una versión nueva
 * en preparación a la vez.
 */
export async function createProviderCourseVersion(scope, courseId, actor) {
  await findOwnedCourse(scope, courseId);

  const { data: source, error } = await supabase
    .from('course_catalog')
    .select('title, description, level, version, content_blocks, competencies, thumbnail_url, duration_hours, due_days, status, review_status')
    .eq('id', courseId)
    .maybeSingle();
  if (error || !source) throw NOT_FOUND();

  if (source.review_status !== 'approved' || source.status === 'archived') {
    throw new ProviderCourseError(409, 'Solo puedes crear una versión nueva de un curso aprobado y vigente.');
  }

  const { data: open } = await supabase
    .from('courses')
    .select('id')
    .eq('parent_course_id', courseId)
    .in('review_status', ['draft', 'in_review', 'rejected'])
    .limit(1);
  if (open?.length > 0) {
    throw new ProviderCourseError(409, 'Ya hay una versión nueva de este curso en preparación o en revisión.');
  }

  let created;
  try {
    created = await createCourse(
      { ...source, version: nextVersion(source.version), status: 'draft' },
      { provider_id: scope.providerId, created_by: scope.lmsUserId, review_status: 'draft', parent_course_id: courseId }
    );
  } catch (error) {
    // Dos peticiones a la vez pasan la revisión de arriba; el índice único (script 0001) deja pasar solo una.
    if (error?.code === '23505') throw new ProviderCourseError(409, 'Ya hay una versión nueva de este curso en preparación o en revisión.');
    throw error;
  }

  await logReviewEvent(created.id, 'version_created', actor, `Basada en la versión ${source.version ?? '1.0'}`);
  return created;
}

/** Historial de revisión de un curso propio. */
export async function listProviderCourseReviews(scope, courseId) {
  await findOwnedCourse(scope, courseId);
  return listReviewEvents(courseId);
}

export async function deleteProviderCourse(scope, courseId) {
  await findEditableCourse(scope, courseId);
  return deleteCourse(courseId, writeScope(scope));
}

export async function uploadProviderCourseImage(scope, body) {
  // Solo un UUID es un curso real: los ids temporales del asistente (p. ej.
  // 'course_1730...' o 'temp') para un curso que aún no se guardó solo sirven
  // de nombre de carpeta, y el prefijo del proveedor ya los aísla.
  if (UUID_PATTERN.test(body.courseId ?? '')) {
    await findOwnedCourse(scope, body.courseId);
  }
  // Carpeta propia por proveedor: las imágenes de una corporación nunca
  // comparten ruta con las de otra ni con las de Clarity.
  return uploadCourseImage(body, `providers/${scope.providerId}/`);
}
