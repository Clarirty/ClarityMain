import { supabase } from '../../config/supabase.js';

// Quizzes y habilidades de un curso: tablas relacionales que se sincronizan sin perder datos.

/**
 * Reemplaza las pruebas del curso (course_quizzes y course_quiz_questions) por las de sus bloques `quiz`,
 * en una sola transacción de la base (replace_course_quizzes). Si falla, el curso conserva las pruebas que tenía y el error llega a quien guardó.
 */
export async function syncRelationalQuizzes(courseId, contentBlocks = []) {
  if (!Array.isArray(contentBlocks)) return;
  const { error } = await supabase.rpc('replace_course_quizzes', { p_course_id: courseId, p_blocks: contentBlocks });
  if (error) throw error;
}

/**
 * Helper para sincronizar la relación N:M entre cursos y habilidades en 'course_skills'.
 * Se aplica por diferencia (agrega las que faltan, quita las que sobran): nunca
 * se vacía la relación antes de saber qué habilidades van a quedar.
 */
export async function syncCourseSkills(courseId, competencies = []) {
  if (!Array.isArray(competencies)) return;

  const { data: currentRows, error: currentError } = await supabase
    .from('course_skills')
    .select('skill_id')
    .eq('course_id', courseId);
  if (currentError) throw currentError;
  const currentIds = new Set((currentRows ?? []).map((row) => row.skill_id));

  let desiredIds = new Set();
  if (competencies.length > 0) {
    const { data: taxonomyItems, error: taxonomyError } = await supabase
      .from('skills')
      .select('id')
      .in('name', competencies);
    if (taxonomyError) throw taxonomyError;
    desiredIds = new Set((taxonomyItems ?? []).map((item) => item.id));
  }

  const toAdd = [...desiredIds].filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !desiredIds.has(id));

  if (toAdd.length > 0) {
    const { error } = await supabase.from('course_skills').insert(toAdd.map((skillId) => ({ course_id: courseId, skill_id: skillId })));
    // 23505: otra petición ya asignó esas habilidades a la vez.
    if (error && error.code !== '23505') throw error;
  }
  if (toRemove.length > 0) {
    const { error } = await supabase.from('course_skills').delete().eq('course_id', courseId).in('skill_id', toRemove);
    if (error) throw error;
  }
}
