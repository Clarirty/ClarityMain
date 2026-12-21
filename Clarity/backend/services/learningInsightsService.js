import { supabase } from '../config/supabase.js';
import { statusError } from '../utils/httpErrors.js';
import { buildPerformance } from './performanceMetrics.js';
import { buildCompanyReport, THRESHOLD } from './companyReport.js';
import { fetchAllPages } from './courseManagementService.js';
import { createExamInsights } from './learningExamInsights.js';
import { buildPersonJourney } from './personJourney.js';
import { CHALLENGES } from './challenges/challengeCatalog.js';
import { CARGO_COLUMN } from './people/userPosition.js';

const mandatoryOrigins = new Set(['diagnostic', 'company']);
const safeArray = value => Array.isArray(value) ? value : [];

function readableOrigin(origin) {
  return ({ diagnostic: 'Diagnóstico', company: 'Empresa', assistant: 'Asistente', self: 'Iniciativa propia' })[origin] || 'Asignación';
}

export function createLearningInsightsService(db = supabase) {
  const { examSkillResults, completedExams, pendingExam } = createExamInsights(db);

  /** Personas activas de la empresa que se capacitan: los Usuarios y, solo si la empresa lo decide (`admins_train`), los Admin. */
  async function trainees(actor, columns = 'id, full_name, email') {
    const { data: company, error } = await db.from('companies').select('admins_train').eq('id', actor.company_id).maybeSingle();
    if (error) throw error;
    const roles = company?.admins_train ? ['Usuario', 'Admin'] : ['Usuario'];
    const users = await fetchAllPages(() => db.from('users').select(`${columns}, role`).eq('company_id', actor.company_id).eq('status', 'active').order('id'));
    return users.filter(user => roles.includes(user.role));
  }

  async function employee(actor) {
    const [enrollmentResult, exams, exam] = await Promise.all([
      db.from('learning_enrollments').select('id, course_id, origin, status, created_at, assigned_at, due_at, courses(id,title,duration_hours,course_skills(skills(name)))').eq('user_id', actor.id).eq('company_id', actor.company_id).order('created_at', { ascending: false }),
      completedExams(actor),
      pendingExam(actor),
    ]);
    if (enrollmentResult.error) throw enrollmentResult.error;
    const enrollments = enrollmentResult.data || [];
    const mandatory = enrollments.filter(item => mandatoryOrigins.has(item.origin));
    const inProgress = enrollments.filter(item => item.status === 'in_progress');
    const completed = enrollments.filter(item => item.status === 'completed');
    const now = Date.now();

    const { byExam, names } = await examSkillResults(exams.map(item => item.id));
    const performance = buildPerformance({ exams, skillScores: byExam, names });
    const skills = performance.competencies.slice(0, 8).map(item => ({ subject: item.name, A: item.current ?? 0, B: item.previous }));

    // Próximas tareas: lo que tiene fecha va primero, por fecha; lo que no tiene fecha límite queda al final.
    const overdue = date => Boolean(date) && Date.parse(date) < now;
    const tasks = [
      ...mandatory.filter(item => item.status === 'in_progress').map(item => ({
        id: item.id,
        date: item.due_at,
        title: item.courses?.title || 'Curso',
        subtitle: overdue(item.due_at) ? 'Vencido: requiere atención' : 'Curso obligatorio pendiente',
        type: overdue(item.due_at) ? 'urgent' : 'course',
      })),
      ...(exam ? [{
        id: `exam-${exam.id}`,
        date: exam.dueAt,
        title: 'Examen diagnóstico',
        subtitle: overdue(exam.dueAt) ? 'Vencido: respóndelo cuanto antes' : 'Pendiente de responder',
        type: overdue(exam.dueAt) ? 'urgent' : 'exam',
      }] : []),
    ].sort((a, b) => (a.date ? Date.parse(a.date) : Infinity) - (b.date ? Date.parse(b.date) : Infinity));

    const kpis = performance.kpis;
    return {
      stats: {
        generalProgress: enrollments.length ? Math.round((completed.length / enrollments.length) * 100) : 0,
        assignedCourses: mandatory.length,
        activeCourses: inProgress.length,
        pendingCourses: tasks.filter(task => task.date).length,
        currentDiagnostic: kpis?.current ?? null,
        previousDiagnostic: kpis?.previous ?? null,
      },
      skills,
      diagnosticExams: {
        initial: kpis?.first ?? kpis?.current ?? null,
        previous: kpis?.previous ?? null,
        current: kpis?.current ?? null,
        improvement: kpis ? kpis.changeSinceStart : null,
        changeSincePrevious: kpis?.changeSincePrevious ?? null,
        trend: kpis?.trendSinceStart ?? null,
        trendSincePrevious: kpis?.trendSincePrevious ?? null,
        completed: exams.length,
        pending: exam ? { dueAt: exam.dueAt, availableAt: exam.availableAt } : null,
        // Resultado general de cada examen, del primero al más reciente, para la línea de evolución.
        history: performance.history.map(entry => ({ version: entry.version, date: entry.date, overall: entry.overall })),
        best: kpis?.best ?? null,
        worst: kpis?.worst ?? null,
        threshold: THRESHOLD,
      },
      activeCourses: enrollments.map(item => ({
        id: item.id,
        name: item.courses?.title || 'Curso',
        origin: readableOrigin(item.origin),
        status: item.status === 'completed' ? 'Completed' : 'Ongoing',
        dueAt: item.due_at,
        mandatory: mandatoryOrigins.has(item.origin),
        category: item.courses?.course_skills?.[0]?.skills?.name || 'General',
      })),
      upcomingTasks: tasks,
    };
  }

  /** Evolución real de la persona entre sus exámenes diagnósticos: antes, ahora y cuánto cambió. */
  async function performance(actor) {
    const exams = await completedExams(actor);
    const { byExam, names } = await examSkillResults(exams.map(item => item.id));
    const result = buildPerformance({ exams, skillScores: byExam, names });
    const { data: enrollments, error } = await db.from('learning_enrollments').select('status').eq('user_id', actor.id).eq('company_id', actor.company_id);
    if (error) throw error;
    return { ...result, threshold: THRESHOLD, courses: { completed: (enrollments || []).filter(item => item.status === 'completed').length, inProgress: (enrollments || []).filter(item => item.status === 'in_progress').length } };
  }

  async function company(actor) {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'COMPANY_DASHBOARD_FORBIDDEN', 'No tienes acceso al panel de tu empresa.');
    // Todo se lee completo y por páginas (la API corta cada respuesta en 1000 filas sin avisar) y solo de quienes
    // se capacitan: el Admin cuenta únicamente si la empresa lo capacita; los inactivos nunca cuentan.
    const [users, allEnrollments, needsResult] = await Promise.all([
      trainees(actor),
      fetchAllPages(() => db.from('learning_enrollments').select('id,user_id,course_id,origin,status,created_at,due_at,courses(id,title)').eq('company_id', actor.company_id).order('created_at', { ascending: false }).order('id')),
      db.from('learning_content_needs').select('id', { count: 'exact', head: true }).eq('company_id', actor.company_id).eq('status', 'open'),
    ]);
    if (needsResult.error) throw needsResult.error;
    const userNames = new Map(users.map(user => [user.id, user.full_name || 'Colaborador']));
    const enrollments = allEnrollments.filter(item => userNames.has(item.user_id));
    const exams = (await Promise.all(chunk(users.map(user => user.id)).map(ids => fetchAllPages(() => db.from('diagnostic_exams').select('id,user_id,status,completed_at').in('user_id', ids).order('id'))))).flat();
    const now = Date.now();
    const active = enrollments.filter(item => item.status === 'in_progress');
    const overdue = active.filter(item => mandatoryOrigins.has(item.origin) && item.due_at && Date.parse(item.due_at) < now);
    const pendingExams = exams.filter(exam => exam.status === 'approved' && !exam.completed_at).length;
    const byCourse = new Map();
    for (const enrollment of enrollments) {
      const id = enrollment.course_id;
      if (!byCourse.has(id)) byCourse.set(id, { id, name: enrollment.courses?.title || 'Curso', students: 0, completed: 0 });
      const entry = byCourse.get(id); entry.students += 1; if (enrollment.status === 'completed') entry.completed += 1;
    }
    const cohorts = [...byCourse.values()].map(item => ({ ...item, progress: item.students ? Math.round((item.completed / item.students) * 100) : 0 })).sort((a, b) => b.students - a.students).slice(0, 6);
    return {
      stats: { employees: users.length, activeCourses: active.length, pendingExams, alerts: overdue.length, contentNeeds: needsResult.count || 0 },
      activity: enrollments.slice(0, 6).map(item => ({ id: item.id, user: userNames.get(item.user_id) || 'Colaborador', action: item.status === 'completed' ? 'tiene como completado' : 'tiene asignado', target: item.courses?.title || 'un curso', time: item.created_at, status: item.status === 'completed' ? 'success' : 'primary' })),
      cohorts,
      alert: overdue.length ? { count: overdue.length, message: `${overdue.length} asignación(es) obligatoria(s) ya vencieron.` } : null,
    };
  }

  const chunk = (items, size = 100) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

  /**
   * Informe de gestión: toda la historia de diagnósticos del equipo (no solo el
   * último) para poder comparar "antes" y "ahora". Los datos se leen completos
   * y por páginas, porque una empresa con varios exámenes por persona supera el
   * tope de filas por consulta; los filtros se aplican en `buildCompanyReport`.
   */
  async function companyReport(actor, filters = {}) {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'COMPANY_DASHBOARD_FORBIDDEN', 'No tienes acceso al panel de tu empresa.');
    const users = await trainees(actor, `id, full_name, email, ${CARGO_COLUMN}`);
    const memberIds = filters.group ? await groupMemberIds(actor, filters.group) : undefined;
    const userIds = users.map(user => user.id);

    const exams = (await Promise.all(chunk(userIds).map(ids => fetchAllPages(() => db.from('diagnostic_exams').select('id, user_id, job_title, version, status, completed_at, correct_count, total_count').in('user_id', ids).order('id'))))).flat();
    const completed = exams.filter(exam => exam.completed_at);
    const questions = (await Promise.all(chunk(completed.map(exam => exam.id)).map(ids => fetchAllPages(() => db.from('diagnostic_exam_questions').select('id, exam_id, skill_id, is_correct').in('exam_id', ids).order('id'))))).flat();
    const skillIds = [...new Set(questions.map(question => question.skill_id).filter(Boolean))];
    const taxonomy = (await Promise.all(chunk(skillIds).map(async ids => {
      const { data, error } = await db.from('skills').select('id, skill:name, skill_subcategories(name, skill_categories(name))').in('id', ids);
      if (error) throw error;
      return data || [];
    }))).flat();
    const categories = await fetchAllPages(() => db.from('skill_categories').select('name, skill_subcategories(name, skills(id))').order('name'));
    const subcategoriesByArea = new Map(categories.map(category => [
      category.name,
      (category.skill_subcategories || []).filter(sub => sub.skills?.length).map(sub => sub.name).sort((a, b) => a.localeCompare(b, 'es')),
    ]));
    const enrollments = await fetchAllPages(() => db.from('learning_enrollments').select('id, user_id, origin, status, due_at, courses(title)').eq('company_id', actor.company_id).order('id'));

    const skills = new Map(taxonomy.map(skill => [skill.id, {
      name: skill.skill,
      area: skill.skill_subcategories?.skill_categories?.name || skill.skill_subcategories?.name || 'General',
      subcategory: skill.skill_subcategories?.name || 'General',
    }]));
    const resultsByExam = new Map();
    for (const question of questions) {
      if (!question.skill_id) continue;
      const bySkill = resultsByExam.get(question.exam_id) || {};
      const entry = bySkill[question.skill_id] || { correct: 0, total: 0 };
      entry.total += 1;
      if (question.is_correct) entry.correct += 1;
      bySkill[question.skill_id] = entry;
      resultsByExam.set(question.exam_id, bySkill);
    }

    // Se agrupa una sola vez por persona: buscar en la lista completa por cada persona crece como personas × filas.
    const groupByUser = rows => {
      const groups = new Map();
      for (const row of rows) (groups.get(row.user_id) || groups.set(row.user_id, []).get(row.user_id)).push(row);
      return groups;
    };
    const examsByUser = groupByUser(exams);
    const enrollmentsByUser = groupByUser(enrollments);
    const now = Date.now();
    const people = users.map(user => {
      const own = examsByUser.get(user.id) || [];
      const latest = [...own].sort((a, b) => b.version - a.version)[0];
      const sameCargo = exam => !exam.job_title || !user.cargo || exam.job_title.trim().toLocaleLowerCase('es') === user.cargo.trim().toLocaleLowerCase('es');
      const reassessmentRequired = Boolean(latest?.job_title && !sameCargo(latest));
      const mine = enrollmentsByUser.get(user.id) || [];
      return {
        id: user.id,
        name: user.full_name || user.email || 'Persona sin nombre',
        email: user.email || null,
        cargo: user.cargo || null,
        pending: reassessmentRequired || Boolean(latest && !latest.completed_at),
        courses: {
          active: mine.filter(item => item.status === 'in_progress').length,
          completed: mine.filter(item => item.status === 'completed').length,
          overdue: mine.filter(item => mandatoryOrigins.has(item.origin) && item.status === 'in_progress' && item.due_at && Date.parse(item.due_at) < now).length,
        },
        courseItems: mine.map(item => ({
          id: item.id,
          title: item.courses?.title || 'Curso',
          origin: readableOrigin(item.origin),
          status: item.status,
          dueAt: item.due_at || null,
          overdue: Boolean(mandatoryOrigins.has(item.origin) && item.status === 'in_progress' && item.due_at && Date.parse(item.due_at) < now),
        })),
        exams: own.filter(exam => exam.completed_at && sameCargo(exam)).map(exam => ({ version: exam.version, date: exam.completed_at, correct: exam.correct_count, total: exam.total_count, skills: resultsByExam.get(exam.id) || {} })),
      };
    });

    return buildCompanyReport({ people, skills, subcategoriesByArea, filters: { ...filters, memberIds } });
  }

  /** Integrantes de un grupo de la empresa, para ver el resumen solo de ese grupo. */
  async function groupMemberIds(actor, groupId) {
    const { data, error } = await db.from('company_groups').select('id, company_group_members(user_id)').eq('id', groupId).eq('company_id', actor.company_id).maybeSingle();
    if (error) throw error;
    if (!data) throw statusError(404, 'GROUP_NOT_FOUND', 'Ese grupo ya no existe.');
    return new Set((data.company_group_members || []).map(member => member.user_id));
  }

  const rowsOrThrow = ({ data, error, count }) => {
    if (error) throw error;
    return { data: data || [], count: count || 0 };
  };

  /**
   * Antes y después de una persona del equipo: sus cursos y desafíos, y si se reflejan en sus diagnósticos por
   * competencia (ver personJourney.js). Solo para el administrador de su empresa.
   */
  async function personJourney(actor, userId) {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'COMPANY_DASHBOARD_FORBIDDEN', 'No tienes acceso al panel de tu empresa.');
    const { data: user, error: userError } = await db.from('users').select(`id, full_name, email, ${CARGO_COLUMN}`).eq('id', userId).eq('company_id', actor.company_id).maybeSingle();
    if (userError) throw userError;
    if (!user) throw statusError(404, 'PERSON_NOT_FOUND', 'Esa persona no está en tu empresa.');

    const sameCargo = exam => !exam.job_title || !user.cargo || exam.job_title.trim().toLocaleLowerCase('es') === user.cargo.trim().toLocaleLowerCase('es');
    const [examRows, enrollmentRows, progress, assignments] = await Promise.all([
      fetchAllPages(() => db.from('diagnostic_exams').select('id, job_title, version, completed_at, correct_count, total_count').eq('user_id', user.id).order('id')),
      fetchAllPages(() => db.from('learning_enrollments').select('id, course_id, origin, status, due_at, completed_at, courses(title)').eq('user_id', user.id).eq('company_id', actor.company_id).order('id')),
      db.from('challenge_progress').select('challenge_id, runs, first_score, best_score, completed_at').eq('user_id', user.id).eq('company_id', actor.company_id).then(rowsOrThrow),
      db.from('challenge_assignments').select('challenge_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('company_id', actor.company_id).then(rowsOrThrow),
    ]);
    const exams = examRows.filter(exam => exam.completed_at && sameCargo(exam));
    const questions = (await Promise.all(chunk(exams.map(exam => exam.id)).map(ids => fetchAllPages(() => db.from('diagnostic_exam_questions').select('id, exam_id, skill_id, is_correct').in('exam_id', ids).order('id'))))).flat();
    const courseIds = [...new Set(enrollmentRows.map(row => row.course_id))];
    const courseSkills = (await Promise.all(chunk(courseIds).map(async ids => {
      const { data, error } = await db.from('course_skills').select('course_id, skill_id').in('course_id', ids);
      if (error) throw error;
      return data || [];
    }))).flat();
    const skillIds = [...new Set([...questions.map(question => question.skill_id), ...courseSkills.map(link => link.skill_id)].filter(Boolean))];
    const taxonomy = (await Promise.all(chunk(skillIds).map(async ids => {
      const { data, error } = await db.from('skills').select('id, skill:name, skill_subcategories(name, skill_categories(name))').in('id', ids);
      if (error) throw error;
      return data || [];
    }))).flat();

    const skills = new Map(taxonomy.map(skill => [skill.id, { name: skill.skill, area: skill.skill_subcategories?.skill_categories?.name || skill.skill_subcategories?.name || 'General' }]));
    const resultsByExam = new Map();
    for (const question of questions) {
      if (!question.skill_id) continue;
      const bySkill = resultsByExam.get(question.exam_id) || {};
      const entry = bySkill[question.skill_id] || { correct: 0, total: 0 };
      entry.total += 1;
      if (question.is_correct) entry.correct += 1;
      bySkill[question.skill_id] = entry;
      resultsByExam.set(question.exam_id, bySkill);
    }
    const skillsByCourse = new Map();
    for (const link of courseSkills) skillsByCourse.set(link.course_id, [...(skillsByCourse.get(link.course_id) || []), link.skill_id]);
    const now = Date.now();

    return buildPersonJourney({
      person: { id: user.id, name: user.full_name || user.email || 'Persona sin nombre', cargo: user.cargo },
      exams: exams.map(exam => ({ version: exam.version, date: exam.completed_at, correct: exam.correct_count, total: exam.total_count, skills: resultsByExam.get(exam.id) || {} })),
      skills,
      courses: enrollmentRows.map(row => ({
        id: row.id, title: row.courses?.title || 'Curso', status: row.status, origin: readableOrigin(row.origin),
        dueAt: row.due_at || null, completedAt: row.completed_at || null, skillIds: skillsByCourse.get(row.course_id) || [],
        overdue: Boolean(mandatoryOrigins.has(row.origin) && row.status === 'in_progress' && row.due_at && Date.parse(row.due_at) < now),
      })),
      challenges: progress.data.map(row => {
        const definition = CHALLENGES.get(row.challenge_id);
        return { id: row.challenge_id, title: definition?.title || 'Desafío', competency: definition?.competency || '', runs: row.runs || 0, firstScore: row.first_score, bestScore: row.best_score, completedAt: row.completed_at };
      }),
      challengesAssigned: assignments.count,
      threshold: THRESHOLD,
      now,
    });
  }

  return { employee, performance, company, companyReport, personJourney };
}
