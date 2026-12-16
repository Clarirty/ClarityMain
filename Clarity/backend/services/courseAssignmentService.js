import { z } from 'zod';
import { supabase } from '../config/supabase.js';
import { uuidSchema } from '../validations/ids.js';
import { reachesCompanyFilter } from './courses/courseReach.js';

/**
 * El administrador de una empresa asigna un curso a personas de SU empresa (origen «company»). La asignación es obligatoria, por eso
 * lleva fecha límite: la que elige el administrador o, si no elige, el plazo del curso (`courses.due_days`); sin ninguna no se asigna.
 * La empresa sale siempre de la sesión (`actor.company_id`), nunca de la petición.
 */
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

export const MAX_PEOPLE_PER_ASSIGNMENT = 200;
const MAX_DUE_DAYS = 730;
const DAY_MS = 86_400_000;
const validDays = value => (Number.isInteger(value) && value > 0 ? value : null);

const inputSchema = z.object({
  courseId: uuidSchema,
  userIds: z.array(uuidSchema).min(1).max(MAX_PEOPLE_PER_ASSIGNMENT),
  dueAt: z.string().max(40).nullish(),
});

export const OUTCOMES = ['assigned', 'upgraded', 'already_assigned', 'already_completed', 'not_eligible'];

export function createCourseAssignmentService(db = supabase, { now = Date.now } = {}) {
  /** Cursos que la empresa puede asignar (publicados y disponibles para ella), cada uno con su plazo en días. */
  async function listAssignable(actor) {
    const companyId = actor.company_id;
    const { data, error } = await db.from('course_catalog').select('id, title, description, duration_hours, competencies, due_days')
      .eq('status', 'published').or(reachesCompanyFilter(companyId)).order('title').limit(500);
    if (error) throw fail(500, 'ASSIGNABLE_FAILED', 'No pudimos cargar los cursos disponibles.');
    return {
      courses: (data || []).map(course => ({ id: course.id, title: course.title, description: course.description ?? '', durationHours: course.duration_hours ?? null, competencies: course.competencies ?? [], dueDays: validDays(course.due_days) })),
    };
  }

  async function courseDueDays(courseId) {
    const { data, error } = await db.from('courses').select('due_days').eq('id', courseId).maybeSingle();
    if (error) throw fail(500, 'ASSIGN_FAILED', 'No pudimos asignar el curso. Inténtalo de nuevo.');
    return validDays(data?.due_days);
  }

  /** La fecha elegida debe ser futura y razonable; sin fecha se usa el plazo del curso. */
  async function resolveDueAt(courseId, requested) {
    if (requested) {
      const time = Date.parse(requested);
      if (!Number.isFinite(time)) throw fail(400, 'INVALID_DUE_DATE', 'La fecha límite no es válida.');
      if (time <= now()) throw fail(400, 'DUE_DATE_IN_PAST', 'La fecha límite debe ser posterior a hoy.');
      if (time > now() + MAX_DUE_DAYS * DAY_MS) throw fail(400, 'DUE_DATE_TOO_FAR', 'La fecha límite no puede superar los 2 años.');
      return new Date(time).toISOString();
    }
    const days = await courseDueDays(courseId);
    if (!days) throw fail(400, 'DUE_DATE_REQUIRED', 'Este curso no tiene plazo: elige una fecha límite.');
    return new Date(now() + days * DAY_MS).toISOString();
  }

  async function assign(actor, input) {
    const parsed = inputSchema.safeParse(input ?? {});
    if (!parsed.success) throw fail(400, 'INVALID_ASSIGNMENT', `Elige un curso y entre 1 y ${MAX_PEOPLE_PER_ASSIGNMENT} personas.`);
    const { courseId, dueAt } = parsed.data;
    const userIds = [...new Set(parsed.data.userIds)];

    const due = await resolveDueAt(courseId, dueAt);
    const { data, error } = await db.rpc('assign_course_to_users', {
      p_company_id: actor.company_id, p_course_id: courseId, p_user_ids: userIds, p_due_at: due, p_assigned_by: actor.id ?? null,
    });
    if (error) {
      const text = String(error.message ?? '');
      if (text.includes('COURSE_NOT_FOUND')) throw fail(404, 'COURSE_NOT_FOUND', 'Ese curso no está disponible para tu empresa.');
      if (text.includes('MANDATORY_DUE_DATE_REQUIRED')) throw fail(400, 'DUE_DATE_REQUIRED', 'La asignación necesita una fecha límite.');
      console.error('[course-assignment]', error);
      throw fail(500, 'ASSIGN_FAILED', 'No pudimos asignar el curso. Inténtalo de nuevo.');
    }

    const results = (data || []).map(row => ({ userId: row.user_id, outcome: row.outcome }));
    const summary = Object.fromEntries(OUTCOMES.map(outcome => [outcome, results.filter(row => row.outcome === outcome).length]));
    return { dueAt: due, results, summary };
  }

  return { listAssignable, assign };
}
