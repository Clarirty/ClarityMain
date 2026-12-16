import { supabase } from '../config/supabase.js';
import { statusError } from '../utils/httpErrors.js';
import { evaluateLearningOpportunity, rankLearningOpportunities, learningContextSchema, matchesLearningScope } from './learningPolicy.js';
import { syncAssistantContentNeeds } from './learningAssignmentService.js';
import { hideQuizAnswers } from './courses/quizAnswers.js';
import { companyAccessModes, effectiveAccessMode } from './courses/companyCourseAccess.js';
import { reachesCompanyFilter } from './courses/courseReach.js';

export function createLearningService(db = supabase, { notify } = {}) {
  const available = (actor, columns) => db.from('course_catalog').select(columns).eq('status', 'published').or(reachesCompanyFilter(actor.company_id));

  async function context(actor) {
    const { data, error } = await db.from('learning_goals').select('*').eq('user_id', actor.id).eq('company_id', actor.company_id).maybeSingle();
    if (error) throw error;
    return data;
  }

  // `lesson_count` evita traer el contenido completo de cada curso solo para contar sus bloques.
  const CATALOG_COLUMNS = 'id,title,description,competencies,skill_ids,thumbnail_url,duration_hours,status,visibility,audience_company_ids,owner_company_id,unlisted,created_at,lesson_count';
  async function companyNames(ids) {
    const names = new Map();
    for (const id of [...new Set(ids.filter(Boolean))]) {
      const { data, error } = await db.from('companies').select('id,name').eq('id', id).maybeSingle();
      if (error) throw error;
      if (data) names.set(id, data.name);
    }
    return names;
  }
  // Quien entra a la empresa después de publicado un curso obligatorio también lo recibe.
  async function syncMandatoryCourses(actor) {
    const { error } = await db.rpc('sync_mandatory_courses', { p_user_id: actor.id, p_company_id: actor.company_id });
    if (error) throw error;
  }

  async function catalog(actor) {
    await syncMandatoryCourses(actor);
    const [courseResult, enrollmentResult, savedContext, modes] = await Promise.all([
      available(actor, CATALOG_COLUMNS),
      db.from('learning_enrollments').select('*').eq('user_id', actor.id).eq('company_id', actor.company_id),
      context(actor),
      companyAccessModes(db, actor.company_id),
    ]);
    if (courseResult.error) throw courseResult.error;
    if (enrollmentResult.error) throw enrollmentResult.error;
    // Los no listados para la empresa solo aparecen a quien los tiene asignados.
    const enrolledIds = new Set(enrollmentResult.data.map(enrollment => enrollment.course_id));
    const courses = courseResult.data.filter(course => effectiveAccessMode(course, actor.company_id, modes) !== 'unlisted' || enrolledIds.has(course.id));
    const names = await companyNames(courses.map(course => course.owner_company_id));
    const enrollmentByCourse = new Map(enrollmentResult.data.map(enrollment => [enrollment.course_id, enrollment]));
    const courseById = new Map(courses.map(course => [course.id, course]));
    // Los perfiles globales por nombre de cargo no son objetivos aprobados por empresa.
    // Hasta integrar ese contrato y resultados reales, no fabricar refuerzos desde intereses.
    const opportunities = rankLearningOpportunities(courses.map(course => evaluateLearningOpportunity({
      course, userId: actor.id, companyId: actor.company_id, context: savedContext,
      enrollment: enrollmentByCourse.get(course.id),
    })).filter(Boolean));
    return { learner: { user_id: actor.id, company_id: actor.company_id }, context: savedContext, courses: opportunities.map(opportunity => {
      // La lista de empresas con acceso es de uso interno: la persona no necesita ver los ids de otras empresas.
      const { audience_company_ids: _audience, owner_company_id: owner, unlisted: _unlisted, ...course } = courseById.get(opportunity.course_id);
      return { ...course, company_name: names.get(owner) || null, opportunity };
    }), role_evidence_available: false };
  }

  async function taxonomy() {
    const { data, error } = await db.from('skills').select('id, skill:name').order('name');
    if (error) throw error;
    return data;
  }

  async function saveContext(actor, input) {
    const parsed = learningContextSchema.safeParse(input);
    if (!parsed.success) throw statusError(400, 'INVALID_LEARNING_CONTEXT', 'Describe tu objetivo entre 10 y 1000 caracteres y revisa las áreas seleccionadas.');
    if (!matchesLearningScope(actor, parsed.data)) throw statusError(401, 'SESSION_SCOPE_CHANGED', 'Tu cuenta u organización cambió. Recarga la página antes de guardar tus objetivos.');
    const { expected_version, goal_summary, project_context, desired_outcome, interested_skill_ids } = parsed.data;
    const confirmed = { goal_summary, project_context, desired_outcome, interested_skill_ids };
    const { data, error } = await db.rpc('save_learning_goal', { p_user_id: actor.id, p_company_id: actor.company_id, p_expected_version: expected_version, p_goal: confirmed });
    if (error) throw error;
    return { ...data, content_gaps: await registerContentGaps(actor, interested_skill_ids, goal_summary) };
  }

  /**
   * Los objetivos ya están guardados; ahora, si la persona quiere crecer en una
   * competencia para la que no hay ningún curso disponible, queda registrada
   * una necesidad para Developer. Un fallo aquí nunca debe perder lo que la
   * persona acaba de guardar.
   */
  async function registerContentGaps(actor, skillIds, goalSummary) {
    try {
      const { gaps } = await syncAssistantContentNeeds(actor, skillIds, goalSummary, db, notify ? { notify } : undefined);
      if (!gaps.length) return [];
      const { data: skills, error } = await db.from('skills').select('id,name').in('id', gaps);
      if (error) throw error;
      return gaps.map(skill_id => ({ skill_id, skill: skills.find(skill => skill.id === skill_id)?.name || 'Competencia' }));
    } catch (cause) {
      console.error('[learning] no se pudieron registrar las necesidades de contenido:', cause);
      return [];
    }
  }

  // Un curso no listado para la empresa solo lo ve quien lo tiene asignado.
  async function hasEnrollment(actor, courseId) {
    const { data, error } = await db.from('learning_enrollments').select('id').eq('user_id', actor.id).eq('company_id', actor.company_id).eq('course_id', courseId).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  async function readCourse(actor, id) {
    const { data, error } = await available(actor, '*').eq('id', id).maybeSingle();
    if (error) throw error;
    const unlisted = data && effectiveAccessMode(data, actor.company_id, await companyAccessModes(db, actor.company_id)) === 'unlisted';
    if (!data || (unlisted && !(await hasEnrollment(actor, id)))) throw statusError(404, 'COURSE_NOT_FOUND', 'El curso ya no está disponible para tu organización.');
    // Sin los datos internos del curso (quién lo creó, a qué empresas se asignó) y sin las respuestas de los quizzes.
    const { audience_company_ids: _audience, created_by: _author, owner_company_id: owner, creation_key: _key, unlisted: _unlisted, mandatory: _mandatory, review_claimed_by: _reviewer, review_claimed_name: _reviewerName, ...course } = data;
    const names = await companyNames([owner]);
    return { ...course, company_name: names.get(owner) || null, content_blocks: hideQuizAnswers(course.content_blocks), can_manage: false };
  }

  async function enroll(actor, id) {
    const { data, error } = await db.rpc('enroll_in_available_course', { p_user_id: actor.id, p_company_id: actor.company_id, p_course_id: id });
    if (error) throw error;
    return data;
  }

  return { context, catalog, taxonomy, saveContext, readCourse, enroll };
}
