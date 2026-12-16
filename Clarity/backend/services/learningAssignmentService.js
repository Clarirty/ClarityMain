import { supabase } from '../config/supabase.js';
import { inBackground } from '../utils/background.js';
import { notifyContentNeed } from './contentNeedNotifier.js';
import { companyAccessModes, effectiveAccessMode } from './courses/companyCourseAccess.js';
import { reachesCompanyFilter } from './courses/courseReach.js';

export const DEFAULT_DIAGNOSTIC_ASSIGNMENT_THRESHOLD = 50;

/**
 * Registra una necesidad de contenido (idempotente) y, si es la primera abierta
 * de esa competencia en toda la plataforma, avisa a Developer. Si ya había otra
 * abierta, Developer ya sabe de ella y está en su cola: no se repite el aviso.
 */
async function registerNeed(db, notify, need) {
  const { data: open, error: openError } = await db.from('learning_content_needs').select('skill_id').eq('skill_id', need.skill_id).eq('status', 'open').limit(1);
  if (openError) throw openError;
  const firstForSkill = (open || []).length === 0;

  const { error } = await db.rpc('register_learning_content_need', {
    p_company_id: need.company_id, p_user_id: need.user_id, p_skill_id: need.skill_id,
    p_source: need.source, p_reason: need.reason, p_due_at: need.due_at,
  });
  if (error) throw error;

  // La necesidad ya quedó registrada y visible en la cola: el aviso a Developer sale en segundo plano, así que
  // un correo caído o lento no frena ni rompe el examen ni el guardado.
  if (firstForSkill) inBackground('contentNeeds', () => notify(need));
}

/**
 * Un curso recién publicado puede resolver necesidades abiertas de las empresas: crea la inscripción obligatoria de
 * quienes lo esperaban. Es idempotente. Va APARTE de la publicación: si falla, el curso ya quedó publicado y no se
 * deshace; se registra y la necesidad se cumplirá la próxima vez que se publique algo que la cubra.
 * @returns {Promise<number>} necesidades resueltas (0 si falló)
 */
export async function fulfillNeedsAfterPublish(courseId, db = supabase) {
  try {
    const { data, error } = await db.rpc('fulfill_learning_content_needs', { p_course_id: courseId });
    if (error) throw error;
    return Number(data) || 0;
  } catch (error) {
    console.error('[learning] No se pudieron cumplir las necesidades abiertas al publicar el curso:', courseId, error);
    return 0;
  }
}

export async function reconcileDiagnosticLearningNeeds(actor, bySkill, db = supabase, { notify = notifyContentNeed } = {}) {
  const gaps = (bySkill || []).filter(item => item.total > 0 && ((item.correct / item.total) * 100) < DEFAULT_DIAGNOSTIC_ASSIGNMENT_THRESHOLD);
  if (!gaps.length) return { registered: 0, fulfilled: 0 };
  await Promise.all(gaps.map(gap => registerNeed(db, notify, {
    company_id: actor.company_id, user_id: actor.id, skill_id: gap.skill_id, source: 'diagnostic',
    reason: `Resultado diagnóstico: ${gap.correct}/${gap.total} en la competencia evaluada.`, due_at: null, // el vencimiento lo pone el curso que la cubra, al asignarlo
  })));

  // Se publica una necesidad antes de buscar contenido: si no existe un curso,
  // Development puede verla de inmediato; si sí existe, el RPC la resuelve y
  // crea la inscripción obligatoria de forma idempotente.
  const { data: availableCourses, error: coursesError } = await db.from('course_catalog')
    .select('id,skill_ids')
    .eq('status', 'published')
    .or(reachesCompanyFilter(actor.company_id));
  if (coursesError) throw coursesError;
  const gapIds = new Set(gaps.map(item => item.skill_id));
  const matchingIds = (availableCourses || []).filter(course => course.skill_ids.some(skillId => gapIds.has(skillId))).map(course => course.id);
  let fulfilled = 0;
  for (const courseId of matchingIds) {
    const { data, error } = await db.rpc('fulfill_learning_content_needs', { p_course_id: courseId });
    if (error) throw error;
    fulfilled += Number(data) || 0;
  }
  return { registered: gaps.length, fulfilled };
}

/**
 * Sincroniza las necesidades "del asistente" con los intereses que la persona
 * confirmó: registra las competencias para las que todavía no hay ningún curso
 * disponible en su organización y cancela las de intereses que ya quitó. No
 * tienen vencimiento: nadie obligó a la persona, es una meta propia. Cuando se
 * publique un curso que las cubra se le asigna automáticamente.
 *
 * @returns {{ gaps: string[] }} competencias sin curso, para avisarle a la persona
 */
export async function syncAssistantContentNeeds(actor, skillIds, goalSummary, db = supabase, { notify = notifyContentNeed } = {}) {
  const wanted = [...new Set(skillIds || [])];

  let cancel = db.from('learning_content_needs')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('company_id', actor.company_id).eq('user_id', actor.id).eq('source', 'assistant').eq('status', 'open');
  if (wanted.length) cancel = cancel.not('skill_id', 'in', `(${wanted.join(',')})`);
  const { error: cancelError } = await cancel;
  if (cancelError) throw cancelError;
  if (!wanted.length) return { gaps: [] };

  // Un curso no listado para la empresa no la cubre entera: no cuenta como "ya hay curso".
  const { data: courses, error: coursesError } = await db.from('course_catalog')
    .select('id,owner_company_id,mandatory,unlisted,skill_ids')
    .eq('status', 'published')
    .or(reachesCompanyFilter(actor.company_id));
  if (coursesError) throw coursesError;
  const modes = await companyAccessModes(db, actor.company_id);
  const listed = (courses || []).filter(course => effectiveAccessMode(course, actor.company_id, modes) !== 'unlisted');
  const covered = new Set(listed.flatMap(course => course.skill_ids));
  const gaps = wanted.filter(skillId => !covered.has(skillId));

  await Promise.all(gaps.map(skill_id => registerNeed(db, notify, {
    company_id: actor.company_id, user_id: actor.id, skill_id, source: 'assistant',
    reason: `Objetivo de aprendizaje: ${String(goalSummary || '').slice(0, 300)}`, due_at: null,
  })));
  return { gaps };
}
