import { supabase } from '../config/supabase.js';
import { HttpError } from '../utils/httpErrors.js';
import { sanitizeContentBlocks } from '../utils/sanitizeRichHtml.js';
import { courseContentChanged } from './courses/courseContentVersion.js';
import { syncRelationalQuizzes, syncCourseSkills } from './courses/courseRelations.js';

// Cursos: catálogo, creación, edición y borrado, con el alcance de quién puede tocar cada uno.

/**
 * Crea un nuevo curso y sincroniza sus habilidades relacionales y quizes
 */
export const createCourse = async (courseData, ownership = {}) => {
  const { content_blocks: rawContentBlocks, category: _category, category_id: _categoryId, competencies, duration_hours, thumbnail_url, ...courseFields } = courseData;
  const content_blocks = sanitizeContentBlocks(rawContentBlocks);

  const payload = {
    // `ownership` (provider_id, created_by, review_status) lo fija el servidor
    // (ver providerCourseService.js), nunca sale del body del cliente.
    ...ownership,
    title: courseFields.title,
    description: courseFields.description,
    level: courseFields.level || null,
    status: courseFields.status || 'draft',
    version: courseFields.version || '1.0',
    content_blocks: content_blocks || [],
    thumbnail_url: thumbnail_url || null,
    ...(courseFields.due_days !== undefined ? { due_days: courseFields.due_days } : {}),
  };

  if (duration_hours !== undefined && duration_hours !== null) {
    payload.duration_hours = Number(duration_hours) || 0;
  }

  const { data, error } = await supabase
    .from('courses')
    .insert([payload])
    .select()
    .single();

  if (error) {
    console.error("❌ Error al insertar en 'courses':", error);
    throw error;
  }

  try {
    await syncCourseSkills(data.id, competencies);
    await syncRelationalQuizzes(data.id, content_blocks);
  } catch (syncError) {
    // Sin esto, quien reintenta crearía un duplicado del curso que quedó a medias.
    try {
      await deleteCourse(data.id);
    } catch (cleanupError) {
      console.error('No se pudo deshacer el curso creado a medias:', cleanupError);
    }
    throw syncError;
  }

  return { ...data, competencies: competencies || [] };
};

/**
 * Estados de revisión en los que un curso de proveedor se puede modificar o
 * borrar desde el panel del proveedor. Developer puede gestionar todos.
 */
export const EDITABLE_REVIEW_STATES = ['draft', 'rejected'];

/**
 * `scope` hace que la condición viaje dentro de la propia escritura (UPDATE o
 * DELETE) y no en una lectura previa: así, si el curso cambia de estado justo
 * en medio (por ejemplo Clarity lo aprueba mientras el proveedor guarda), la
 * escritura no toca nada y se responde 409 en vez de pisar lo aprobado.
 *   - `providerId`: el curso debe ser de esa corporación.
 *   - `reviewStates`: el curso debe estar en uno de esos estados de revisión.
 */
const applyScope = (query, scope = {}) => {
  let scoped = query;
  if (scope.providerId) scoped = scoped.eq('provider_id', scope.providerId);
  if (scope.reviewStates) scoped = scoped.in('review_status', scope.reviewStates);
  return scoped;
};

const isScoped = (scope = {}) => Boolean(scope.providerId || scope.reviewStates);

const missedWrite = (scope) =>
  isScoped(scope)
    ? new HttpError(409, 'El curso cambió de estado y ya no se puede modificar. Recarga la página.')
    : new HttpError(404, 'Curso no encontrado.');

/**
 * El proveedor mantiene su flujo de revisión; Developer puede gestionar sus
 * cursos en cualquier estado sin cambiar la publicación accidentalmente.
 */
async function resolveTeamScope(id, allowAnyReviewState = false) {
  const { data: course, error } = await supabase
    .from('courses')
    .select('id, provider_id, review_status')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!course) throw new HttpError(404, 'Curso no encontrado.');
  if (!course.provider_id) return { providerCourse: false, scope: undefined };

  if (!allowAnyReviewState && !EDITABLE_REVIEW_STATES.includes(course.review_status)) {
    throw new HttpError(409, 'Este curso es de un proveedor y está en revisión o ya fue aprobado. Para corregirlo, el proveedor debe crear una versión nueva.');
  }
  return { providerCourse: true, scope: allowAnyReviewState ? undefined : { reviewStates: EDITABLE_REVIEW_STATES } };
}

export const updateCourseByTeam = async (id, courseData, allowAnyReviewState = false) => {
  const { providerCourse, scope } = await resolveTeamScope(id, allowAnyReviewState);
  const { status: _status, ...withoutStatus } = courseData;
  return updateCourse(id, providerCourse ? withoutStatus : courseData, allowAnyReviewState ? undefined : scope);
};

export const updateCourseContentByTeam = async (id, contentBlocks, allowAnyReviewState = false) => {
  const { scope } = await resolveTeamScope(id, allowAnyReviewState);
  return updateCourseContent(id, contentBlocks, allowAnyReviewState ? undefined : scope);
};

export const deleteCourseByTeam = async (id, allowAnyReviewState = false) => {
  const { scope } = await resolveTeamScope(id, allowAnyReviewState);
  return deleteCourse(id, allowAnyReviewState ? undefined : scope);
};

/**
 * Actualiza un curso existente por ID
 */
export const updateCourse = async (id, courseData, scope) => {
  const { content_blocks: rawContentBlocks, category: _category, category_id: _categoryId, competencies, duration_hours, thumbnail_url, ...courseFields } = courseData;
  const content_blocks = sanitizeContentBlocks(rawContentBlocks);

  const payload = {
    title: courseFields.title,
    description: courseFields.description,
    ...(courseFields.level !== undefined ? { level: courseFields.level || null } : {}),
    ...(courseFields.status ? { status: courseFields.status } : {}),
    ...(courseFields.version ? { version: courseFields.version } : {}),
    ...(thumbnail_url !== undefined ? { thumbnail_url } : {}),
    ...(content_blocks ? { content_blocks } : {}),
    ...(courseFields.due_days !== undefined ? { due_days: courseFields.due_days } : {}),
  };

  if (duration_hours !== undefined && duration_hours !== null) {
    payload.duration_hours = Number(duration_hours) || 0;
  }

  const { data, error } = await applyScope(supabase.from('courses').update(payload).eq('id', id), scope)
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!data) throw missedWrite(scope);
  courseContentChanged(id);

  if (competencies) {
    await syncCourseSkills(id, competencies);
  }

  if (content_blocks) {
    await syncRelationalQuizzes(id, content_blocks);
  }

  return competencies ? { ...data, competencies } : data;
};

/**
 * Actualiza solo los bloques de contenido de un curso
 */
export const updateCourseContent = async (id, content_blocks, scope) => {
  const { data, error } = await applyScope(supabase.from('courses').update({ content_blocks: sanitizeContentBlocks(content_blocks) }).eq('id', id), scope)
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!data) throw missedWrite(scope);
  courseContentChanged(id);
  return data;
};

/**
 * Elimina un curso y todo lo suyo en una sola transacción (delete_course_cascade):
 * pruebas, competencias, accesos e inscripciones con su avance e intentos. Las necesidades de
 * aprendizaje que el curso había cubierto vuelven a quedar abiertas. El alcance (proveedor dueño y
 * estados de revisión) se comprueba dentro de la misma transacción.
 */
export const deleteCourse = async (id, scope = {}) => {
  const { data, error } = await supabase.rpc('delete_course_cascade', {
    p_course_id: id,
    p_provider_id: scope.providerId ?? null,
    p_review_states: scope.reviewStates ?? null,
  });
  if (error) {
    if (String(error.message ?? '').includes('COURSE_NOT_FOUND')) throw missedWrite(scope);
    throw error;
  }
  courseContentChanged(id);

  return {
    message: 'Curso eliminado correctamente',
    removedEnrollments: data?.enrollments ?? 0,
    reopenedNeeds: data?.reopened_needs ?? 0,
  };
};
