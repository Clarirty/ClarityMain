import { supabase } from '../config/supabase.js';
import { fetchAllPages } from '../utils/fetchAllPages.js';
import { MAX_POSITION_NAME_LENGTH, cleanPositionName, findPosition } from '../utils/positionKey.js';
import { assignInBackground } from './diagnostic/assignment/index.js';
import { createSupabaseDiagnosticRepository } from './diagnostic/diagnosticRepository.js';
import { createLaboratoryExamService } from './diagnostic/laboratoryExamService.js';
import { getCompanyContext, loadCompanyBrief } from './companyContextService.js';
import { CARGO_COLUMN } from './people/userPosition.js';

/**
 * Perfil de la empresa para su administrador: datos generales, resumen de cada persona del equipo,
 * tarjetas del laboratorio y corrección de cargos. Todo se limita a la empresa de quien consulta
 * (`actor.company_id`): nada de otra organización se lee ni se modifica.
 */
const fail = (status, message) => Object.assign(new Error(message), { status });

const REQUIRED_ORIGINS = new Set(['diagnostic', 'company']);
const percentOf = (correct, total) => (Number.isFinite(correct) && Number.isFinite(total) && total > 0 ? Math.round((correct / total) * 100) : null);

// Los `.in()` con muchos ids hacen una dirección demasiado larga: se piden en grupos.
const chunk = (items, size = 100) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

const groupBy = (rows, key) => {
  const groups = new Map();
  for (const row of rows) (groups.get(row[key]) || groups.set(row[key], []).get(row[key])).push(row);
  return groups;
};

/**
 * @param {{ onCargoChanged?: (userId: string) => void, examsService?: object }} [deps]
 *   onCargoChanged: al cambiar el cargo se le entrega el examen del cargo nuevo (o se reemplaza el que no ha respondido).
 */
export function createCompanyProfileService(db = supabase, {
  onCargoChanged = (userId) => assignInBackground('team_cargo_updated', (assignment) => assignment.handleCargoChange(userId)),
  examsService = createLaboratoryExamService(createSupabaseDiagnosticRepository(db), { loadCompanyBrief, getCompanyContext }),
} = {}) {
  const examRepo = createSupabaseDiagnosticRepository(db);
  async function companyUser(actor, userId) {
    const { data, error } = await db.from('users').select('id').eq('id', userId).eq('company_id', actor.company_id).maybeSingle();
    if (error) throw fail(500, 'No pudimos verificar a esta persona.');
    if (!data) throw fail(404, 'No encontramos a esta persona en tu empresa.');
    return data;
  }
  async function companyExam(actor, examId) {
    const { data, error } = await db.from('diagnostic_exams').select('id,user_id').eq('id', examId).maybeSingle();
    if (error) throw fail(500, 'No pudimos verificar esta versión.');
    if (!data) throw fail(404, 'No encontramos esta versión.');
    await companyUser(actor, data.user_id);
    return data;
  }
  async function profile(actor) {
    const { data: company, error } = await db.from('companies')
      .select('id,name,description,plan_name,renewal_date,course_creation_limit,diagnostic_exam_due_days,user_limit,special_permissions')
      .eq('id', actor.company_id).maybeSingle();
    if (error || !company) throw fail(500, 'No pudimos cargar el perfil de tu empresa.');
    const [{ count: members, error: membersError }, { count: courses, error: coursesError }, positionsResult] = await Promise.all([
      db.from('users').select('id', { count: 'exact', head: true }).eq('company_id', company.id).eq('status', 'active'),
      db.from('courses').select('id', { count: 'exact', head: true }).eq('owner_company_id', company.id),
      // Cargos que ya están en uso por personas activas.
      db.from('users').select('position_id').eq('company_id', company.id).eq('status', 'active'),
    ]);
    if (membersError || coursesError || positionsResult.error) throw fail(500, 'No pudimos completar el perfil de tu empresa.');
    const activePositions = new Set((positionsResult.data || []).map(user => user.position_id).filter(Boolean)).size;
    return { ...company, active_members: members || 0, owned_courses: courses || 0, active_positions: activePositions };
  }

  /** Competencias (con su área) por id, para nombrar los resultados de un diagnóstico. */
  async function skillNamesFor(skillIds) {
    if (!skillIds.length) return new Map();
    const groups = await Promise.all(chunk(skillIds).map(async ids => {
      const { data, error } = await db.from('skills').select('id,name,skill_subcategories(name,skill_categories(name))').in('id', ids);
      if (error) throw fail(500, 'No pudimos identificar las competencias del equipo.');
      return data || [];
    }));
    return new Map(groups.flat().map(skill => [skill.id, { name: skill.name, area: skill.skill_subcategories?.skill_categories?.name || skill.skill_subcategories?.name || 'General' }]));
  }

  // Resumen operativo de cada persona de la empresa. Es deliberadamente de solo lectura: el administrador
  // identifica prioridades aquí y gestiona las acciones de aprendizaje desde los módulos correspondientes.
  async function team(actor) {
    const companyId = actor.company_id;
    // Todo se lee completo y por páginas: la API corta cada respuesta en 1000 filas sin avisar, y una empresa
    // con cientos de personas supera eso en inscripciones, exámenes y respuestas.
    const readAll = async (message, makeQuery) => {
      try { return await fetchAllPages(makeQuery); } catch { throw fail(500, message); }
    };
    const [users, enrollments, { data: company }] = await Promise.all([
      readAll('No pudimos cargar los datos del equipo.', () => db.from('users').select(`id,full_name,email,role,status,${CARGO_COLUMN}`).eq('company_id', companyId).order('full_name').order('id')),
      readAll('No pudimos cargar los datos del equipo.', () => db.from('learning_enrollments').select('user_id,origin,status,due_at,courses(title)').eq('company_id', companyId).order('id')),
      db.from('companies').select('admins_train').eq('id', companyId).maybeSingle(),
    ]);

    const userIds = users.map(user => user.id);
    const exams = (await Promise.all(chunk(userIds).map(ids => readAll('No pudimos cargar los diagnósticos del equipo.',
      () => db.from('diagnostic_exams').select('id,user_id,job_title,status,completed_at,created_at,correct_count,total_count').in('user_id', ids).order('created_at', { ascending: false }).order('id'))))).flat();

    const latestExam = new Map();
    for (const exam of exams) if (!latestExam.has(exam.user_id)) latestExam.set(exam.user_id, exam);
    const latestExamIds = [...latestExam.values()].filter(exam => exam.completed_at).map(exam => exam.id);
    const answers = (await Promise.all(chunk(latestExamIds).map(ids => readAll('No pudimos analizar las competencias del equipo.',
      () => db.from('diagnostic_exam_questions').select('exam_id,skill_id,is_correct').in('exam_id', ids).order('id'))))).flat();
    const skillNames = await skillNamesFor([...new Set(answers.map(answer => answer.skill_id).filter(Boolean))]);
    const answersByExam = groupBy(answers, 'exam_id');
    const enrollmentsByUser = groupBy(enrollments, 'user_id');

    const now = Date.now();
    const members = users.map(user => {
      const enrollments = enrollmentsByUser.get(user.id) || [];
      const currentExam = latestExam.get(user.id);
      const active = enrollments.filter(item => item.status === 'in_progress').length;
      const completed = enrollments.filter(item => item.status === 'completed').length;
      const overdue = enrollments.filter(item => REQUIRED_ORIGINS.has(item.origin) && item.status === 'in_progress' && item.due_at && Date.parse(item.due_at) < now).length;
      const reassessmentRequired = Boolean(currentExam?.job_title && user.cargo && currentExam.job_title.trim().toLocaleLowerCase('es') !== user.cargo.trim().toLocaleLowerCase('es'));
      const pendingDiagnostic = reassessmentRequired || Boolean(currentExam && !currentExam.completed_at);
      const score = currentExam?.completed_at && !reassessmentRequired ? percentOf(currentExam.correct_count, currentExam.total_count) : null;
      const bySkill = new Map();
      for (const answer of reassessmentRequired ? [] : answersByExam.get(currentExam?.id) || []) {
        const taxonomySkill = skillNames.get(answer.skill_id);
        const item = bySkill.get(answer.skill_id) || { id: answer.skill_id, name: taxonomySkill?.name || 'Competencia', area: taxonomySkill?.area || 'General', correct: 0, total: 0 };
        item.total += 1; if (answer.is_correct) item.correct += 1;
        bySkill.set(answer.skill_id, item);
      }
      const skills = [...bySkill.values()].map(item => ({ id: item.id, name: item.name, area: item.area, score: Math.round((item.correct / item.total) * 100) })).sort((left, right) => left.score - right.score);
      const gaps = skills.filter(skill => skill.score < 70).slice(0, 3);
      return {
        id: user.id, name: user.full_name || user.email, email: user.email, cargo: user.cargo || 'Sin cargo definido', role: user.role, status: user.status,
        courses: { total: enrollments.length, active, completed, overdue },
        diagnostic: { pending: pendingDiagnostic, reassessmentRequired, score, completedAt: reassessmentRequired ? null : currentExam?.completed_at || null },
        skills,
        gaps,
        needsAttention: overdue > 0 || pendingDiagnostic || gaps.length > 0,
      };
    });
    return { members, adminsTrain: Boolean(company?.admins_train) };
  }

  // Laboratorio de la empresa: el administrador consulta las tarjetas y resultados ya creados para su
  // organización; no puede crear diagnósticos desde aquí ni consultar información de otras empresas.
  async function laboratory(actor) {
    // Primero delimitamos explícitamente los usuarios de la empresa. Evitamos depender de una relación
    // anidada de PostgREST para que el laboratorio no quede vacío cuando la relación todavía no está cacheada.
    const { data: users, error: usersError } = await db.from('users').select(`id,full_name,email,${CARGO_COLUMN}`).eq('company_id', actor.company_id);
    if (usersError) throw fail(500, 'No pudimos identificar a las personas de tu empresa.');
    const people = new Map((users || []).map(user => [user.id, user]));
    const userIds = [...people.keys()];
    const data = (await Promise.all(chunk(userIds).map(ids => fetchAllPages(() => db.from('diagnostic_exams')
      .select('id,user_id,job_title,version,status,created_at,approved_at,completed_at,correct_count,total_count')
      .in('user_id', ids).order('id'))))).flat();
    const cards = data.map(exam => {
      const person = people.get(exam.user_id);
      return {
        id: exam.id, version: exam.version, status: exam.status, createdAt: exam.created_at, completedAt: exam.completed_at,
        user: { id: exam.user_id, name: person?.full_name || person?.email || 'Persona sin nombre', email: person?.email || '', cargo: person?.cargo || 'Sin cargo definido' },
        score: exam.completed_at ? percentOf(exam.correct_count, exam.total_count) : null,
      };
    });
    const byUser = groupBy(data, 'user_id');
    const latest = [...byUser.values()].map(versions => versions.reduce((best, exam) => exam.version > best.version ? exam : best));
    const summaries = await examRepo.listQuestionSummaries(latest.map(exam => exam.id));
    const skillsByExam = groupBy(summaries, 'exam_id');
    const taxonomy = await examRepo.getSkills([...new Set(summaries.map(row => row.skill_id).filter(Boolean))]);
    const taxonomyById = new Map(taxonomy.map(skill => [skill.id, skill]));
    const { data: company, error: companyError } = await db.from('companies').select('name').eq('id', actor.company_id).maybeSingle();
    if (companyError) throw fail(500, 'No pudimos cargar el laboratorio de tu empresa.');
    const fichas = latest.map(exam => {
      const person = people.get(exam.user_id);
      const skills = skillsByExam.get(exam.id) || [];
      return {
        id: exam.id, jobTitle: exam.job_title || person?.cargo || 'Sin cargo definido', status: exam.status,
        createdAt: exam.created_at, approvedAt: exam.approved_at,
        user: { id: exam.user_id, full_name: person?.full_name || person?.email || 'Usuario asignado', email: person?.email || '', companies: company ? { name: company.name } : null },
        skillIds: [...new Set(skills.map(row => row.skill_id))],
        skills: [...new Set(skills.map(row => row.skill_id))].map(id => taxonomyById.get(id)).filter(Boolean),
        totalQuestions: skills.length,
        versions: byUser.get(exam.user_id).slice().sort((a, b) => b.version - a.version).map(version => ({
          id: version.id, version: version.version, status: version.status, createdAt: version.created_at,
          completedAt: version.completed_at, correct: version.correct_count, total: version.total_count,
          percentage: version.completed_at ? percentOf(version.correct_count, version.total_count) : null,
        })),
      };
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { cards, fichas };
  }

  async function laboratoryTarget(actor, userId) {
    await companyUser(actor, userId);
    // El objetivo que la persona escribió para aprender es suyo: el examen lo usa para generarse, pero el administrador
    // de la empresa ve el avance y los resultados, no lo que anotó como meta personal.
    return { ...(await examsService.getTargetContext(userId)), personalContext: null };
  }
  async function laboratoryVersion(actor, examId) {
    await companyExam(actor, examId);
    return examsService.getExamDetail(examId, { hidePendingAnswers: true });
  }
  async function laboratoryReport(actor, examId) {
    await companyExam(actor, examId);
    return examsService.getExamReport(examId, { hidePendingAnswers: true });
  }

  async function positions(actor) {
    const { data, error } = await db.from('company_positions').select('id,name').eq('company_id', actor.company_id).order('name');
    if (error) throw fail(500, 'No pudimos cargar los cargos aprobados de tu empresa.');
    return { positions: data || [] };
  }

  // El administrador puede corregir el cargo de una persona de su propia empresa, sin tocar otra compañía.
  async function updateCargo(actor, userId, input) {
    // El cargo sale del catálogo de la empresa; al cambiarlo se le entrega el examen del cargo nuevo.
    const cargo = typeof input === 'string' ? cleanPositionName(input) : '';
    if (!cargo || cargo.length > MAX_POSITION_NAME_LENGTH) throw fail(400, 'Selecciona un cargo del catálogo.');
    const { data: current, error: currentError } = await db.from('users').select('id,position_id').eq('id', userId).eq('company_id', actor.company_id).maybeSingle();
    if (currentError) throw fail(500, 'No pudimos verificar a esta persona.');
    if (!current) throw fail(404, 'No encontramos a esta persona en tu empresa.');
    const selected = findPosition((await positions(actor)).positions, cargo);
    if (!selected) throw fail(400, 'Ese cargo no está en el catálogo. Solicita a Clarity que lo agregue mediante un ticket.');
    if (current.position_id === selected.id) return { id: current.id, cargo: selected.name, reassessmentRequired: false };
    const { data, error } = await db.from('users').update({ position_id: selected.id, position_status: 'confirmed' }).eq('id', userId).eq('company_id', actor.company_id).select('id').maybeSingle();
    if (error) throw fail(500, 'No pudimos actualizar el cargo.');
    if (!data) throw fail(404, 'No encontramos a esta persona en tu empresa.');
    onCargoChanged(data.id); // si ya tenía un examen sin responder de otro cargo se reemplaza; si no tenía, se le entrega
    return { id: data.id, cargo: selected.name, reassessmentRequired: true };
  }

  return { profile, team, laboratory, laboratoryTarget, laboratoryVersion, laboratoryReport, positions, updateCargo };
}
