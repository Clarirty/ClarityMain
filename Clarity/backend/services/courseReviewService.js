import { supabase } from '../config/supabase.js';
import { inBackground } from '../utils/background.js';
import { notifyCourseDecision } from './courseReviewEmailService.js';
import { reviewCourse } from './courses/courseStatus.js';
import { fulfillNeedsAfterPublish } from './learningAssignmentService.js';

/**
 * Flujo de revisión de cursos de proveedor, lado Clarity: historial de eventos,
 * toma de la revisión por un revisor y decisión (aprobar/rechazar) con aviso al
 * proveedor. El lado del proveedor (enviar, retirar, nueva versión) vive en
 * providerCourseService.js y usa `logReviewEvent`.
 */

const httpError = (status, message) => Object.assign(new Error(message), { status });

/**
 * Quién actúa, a partir de la sesión (`req.auth`) y de su fila en `users` (`req.identity`).
 * El id es el de `users`; `null` si no se puede saber.
 */
export function reviewActorFrom(auth, identity) {
  const user = auth?.user ?? {};
  return {
    id: identity?.id ?? null,
    name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email || 'Equipo de Clarity',
    email: user.email ?? null,
  };
}

/** Registra un evento en el historial. Nunca lanza: el historial no puede tumbar la acción que registra. */
export async function logReviewEvent(courseId, event, actor, notes = null) {
  const { error } = await supabase.from('course_review_events').insert({
    course_id: courseId,
    event,
    actor_id: actor?.id ?? null,
    notes,
  });
  if (error) console.error('[course-review] No se pudo registrar el evento del historial:', error.message);
}

/**
 * IDs de todas las versiones de un curso (la raíz y todas las que descienden de
 * ella), a partir de cualquiera de ellas: sube por `parent_course_id` hasta la
 * raíz y baja por los hijos. Las versiones se encadenan (cada una nace de la
 * anterior), así que la profundidad es pequeña.
 */
export async function getCourseFamilyIds(courseId) {
  let rootId = courseId;
  for (let depth = 0; depth < 50; depth += 1) {
    const { data } = await supabase.from('courses').select('parent_course_id').eq('id', rootId).maybeSingle();
    if (!data?.parent_course_id) break;
    rootId = data.parent_course_id;
  }

  const ids = [rootId];
  let frontier = [rootId];
  while (frontier.length > 0 && ids.length < 200) {
    const { data, error } = await supabase.from('courses').select('id').in('parent_course_id', frontier);
    if (error) throw error;
    frontier = (data ?? []).map((row) => row.id).filter((id) => !ids.includes(id));
    ids.push(...frontier);
  }
  return ids;
}

/**
 * Historial de revisión de un curso: uno solo para todas sus versiones. Cada
 * evento indica a qué versión corresponde, para poder filtrarlo.
 */
export async function listReviewEvents(courseId) {
  const familyIds = await getCourseFamilyIds(courseId);

  const [events, courses] = await Promise.all([
    supabase
      .from('course_review_events')
      .select('id, course_id, event, notes, created_at, actor:users(full_name, email)')
      .in('course_id', familyIds)
      .order('created_at', { ascending: true }),
    supabase.from('courses').select('id, version').in('id', familyIds),
  ]);
  if (events.error) throw events.error;
  if (courses.error) throw courses.error;

  const versionById = new Map(courses.data.map((course) => [course.id, course.version || '1.0']));
  return events.data.map(({ actor, ...event }) => ({
    ...event,
    actor_name: actor?.full_name || actor?.email || null,
    version: versionById.get(event.course_id) ?? '1.0',
  }));
}

async function getCourseForReview(courseId) {
  const { data, error } = await supabase
    .from('courses')
    .select('id, title, review_status, review_claimed_by, provider_id, reviewer:users!courses_review_claimed_by_fkey(full_name, email), creator:users!courses_created_by_fkey(email)')
    .eq('id', courseId)
    .maybeSingle();
  if (error || !data) throw httpError(404, 'Curso no encontrado.');
  const { reviewer, creator, ...course } = data;
  return { ...course, review_claimed_name: reviewer?.full_name || reviewer?.email || null, creator_email: creator?.email ?? null };
}

/** El revisor "toma" un curso en revisión: nadie más puede decidirlo hasta que lo libere. */
export async function claimReview(actor, courseId) {
  if (!actor.id) throw httpError(400, 'No pudimos identificarte como revisor.');

  const { data, error } = await supabase
    .from('courses')
    .update({ review_claimed_by: actor.id, review_claimed_at: new Date().toISOString() })
    .eq('id', courseId)
    .eq('review_status', 'in_review')
    .is('review_claimed_by', null)
    .select()
    .maybeSingle();
  if (error) throw error;

  if (!data) {
    const course = await getCourseForReview(courseId);
    if (course.review_status !== 'in_review') throw httpError(409, 'Este curso ya no está pendiente de revisión.');
    if (course.review_claimed_by === actor.id) return course; // ya lo tenías
    throw httpError(409, `Ya lo está revisando ${course.review_claimed_name ?? 'otra persona'}.`);
  }

  await logReviewEvent(courseId, 'claimed', actor);
  return data;
}

/** Quien tomó la revisión la suelta, para que otra persona pueda tomarla o decidirla. */
export async function releaseReview(actor, courseId) {
  const { data, error } = await supabase
    .from('courses')
    .update({ review_claimed_by: null, review_claimed_at: null })
    .eq('id', courseId)
    .eq('review_status', 'in_review')
    .eq('review_claimed_by', actor.id ?? '')
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw httpError(409, 'Solo quien tomó la revisión puede liberarla.');

  await logReviewEvent(courseId, 'released', actor);
  return data;
}

/**
 * Aprueba o rechaza un curso. Si otra persona lo tiene tomado, no se puede
 * decidir (se le pide que lo libere); si nadie lo tomó, lo decide cualquiera.
 * Después avisa por correo a quien envió el curso.
 */
export async function decideCourse(actor, courseId, decision, notes) {
  const course = await getCourseForReview(courseId);
  if (course.review_status !== 'in_review') throw httpError(409, 'Este curso ya no está pendiente de revisión.');
  if (course.review_claimed_by && course.review_claimed_by !== actor.id) {
    throw httpError(409, `Lo está revisando ${course.review_claimed_name ?? 'otra persona'}. Pídele que lo libere o que decida él.`);
  }

  const result = await reviewCourse(courseId, decision, notes, actor.id);
  await logReviewEvent(courseId, decision, actor, decision === 'rejected' ? notes : null);
  // Aprobar publica el curso: si cubre algo que una empresa venía esperando, se le asigna a quien lo necesitaba.
  if (decision === 'approved') await fulfillNeedsAfterPublish(courseId);

  // Aviso a quien envió el curso, en segundo plano: si el correo falla o tarda, la decisión ya quedó.
  if (course.creator_email) {
    inBackground('course-review', async () => {
      await notifyCourseDecision({ to: course.creator_email, courseTitle: course.title, decision, notes, reviewerName: actor.name });
    });
  }

  return result;
}
