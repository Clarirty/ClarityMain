import { examDueAt } from './diagnostic/diagnosticExamService.js';

/** Consultas de exámenes diagnósticos que usan los resúmenes de aprendizaje (persona, empresa y reportes). */
export function createExamInsights(db) {
  /** Aciertos por competencia de cada examen: examId -> Map(skillId -> { correct, total }), más los nombres. */
  async function examSkillResults(examIds) {
    const byExam = new Map();
    const names = new Map();
    if (!examIds.length) return { byExam, names };
    const { data: questions, error } = await db.from('diagnostic_exam_questions').select('exam_id, skill_id, is_correct').in('exam_id', examIds);
    if (error) throw error;
    for (const question of questions || []) {
      if (!question.skill_id) continue;
      if (!byExam.has(question.exam_id)) byExam.set(question.exam_id, new Map());
      const skills = byExam.get(question.exam_id);
      const entry = skills.get(question.skill_id) || { correct: 0, total: 0 };
      entry.total += 1;
      if (question.is_correct) entry.correct += 1;
      skills.set(question.skill_id, entry);
    }
    const skillIds = [...new Set((questions || []).map(question => question.skill_id).filter(Boolean))];
    if (skillIds.length) {
      const { data: taxonomy, error: taxonomyError } = await db.from('skills').select('id,name').in('id', skillIds);
      if (taxonomyError) throw taxonomyError;
      for (const skill of taxonomy || []) names.set(skill.id, skill.name);
    }
    return { byExam, names };
  }

  async function completedExams(actor) {
    const { data, error } = await db.from('diagnostic_exams').select('id, version, completed_at, correct_count, total_count').eq('user_id', actor.id).not('completed_at', 'is', null).order('version', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  /**
   * Examen diagnóstico pendiente de responder y su fecha límite. El plazo lo
   * define el administrador de la empresa. En los exámenes automáticos se cuenta desde que la persona los abre por primera vez
   * (sin abrir no hay fecha: aún no los ha visto); en los manuales, desde que quedaron disponibles. Sin plazo configurado no hay fecha límite.
   */
  async function pendingExam(actor) {
    const [examResult, companyResult] = await Promise.all([
      db.from('diagnostic_exams').select('id, version, job_title, status, completed_at, approved_at, created_at, source, first_opened_at').eq('user_id', actor.id).order('version', { ascending: false }).limit(1),
      actor.company_id ? db.from('companies').select('diagnostic_exam_due_days').eq('id', actor.company_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (examResult.error) throw examResult.error;
    if (companyResult.error) throw companyResult.error;
    const latest = (examResult.data || [])[0];
    if (!latest || latest.status !== 'approved' || latest.completed_at
      || (actor.cargo && latest.job_title && actor.cargo.trim().toLocaleLowerCase('es') !== latest.job_title.trim().toLocaleLowerCase('es'))) return null;
    const availableAt = latest.approved_at || latest.created_at;
    const days = Number(companyResult.data?.diagnostic_exam_due_days);
    const dueAt = examDueAt({ ...latest, approved_at: availableAt }, Number.isInteger(days) && days > 0 ? days : null);
    return { id: latest.id, availableAt, dueAt };
  }

  return { examSkillResults, completedExams, pendingExam };
}
