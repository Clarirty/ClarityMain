import { z } from 'zod';
import { supabase } from '../config/supabase.js';
import { statusError } from '../utils/httpErrors.js';
import { fetchAllPages } from '../utils/fetchAllPages.js';
import { sanitizeContentBlocks } from '../utils/sanitizeRichHtml.js';
import { groupContentNeeds } from './contentNeeds.js';
import { COURSE_LIST_COLUMNS } from './courses/courseColumns.js';
import { hideQuizAnswers } from './courses/quizAnswers.js';
import { courseContentChanged } from './courses/courseContentVersion.js';
import { uuidSchema } from '../validations/ids.js';
import { canReadCourse, canManageCourse, courseInputSchema, presentCourse, validatePublication } from './coursePolicy.js';
import { notifyTicketEvent } from './ticketNotifier.js';
import { ACCESS_MODES, companyAccessModes, effectiveAccessMode } from './courses/companyCourseAccess.js';
import { assertRecipientsAvailable, RECIPIENTS_MESSAGE } from './courses/courseRecipients.js';

const recipientIds = max => z.array(uuidSchema).max(max).default([]).transform(ids => [...new Set(ids)]);
const accessSchema = z.object({ mode: z.enum(ACCESS_MODES), recipient_user_ids: recipientIds(1000), recipient_group_ids: recipientIds(200) });

export { fetchAllPages };

export function createCourseManagementService(db = supabase, { notify = notifyTicketEvent } = {}) {
  async function readCourse(actor, id, { manage = false } = {}) {
    const { data, error } = await db.from('course_catalog').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data || !(manage ? canManageCourse(actor, data) : canReadCourse(actor, data))) {
      throw statusError(404, 'COURSE_NOT_FOUND', 'El curso no está disponible para tu cuenta.');
    }
    return data;
  }

  /**
   * Un curso tal como lo ve quien pidió leerlo. El equipo de Clarity y quien puede gestionar el curso lo ven
   * completo; quien solo puede leerlo (p. ej. un Admin ante un curso global o de otra empresa) no recibe las
   * respuestas de los quizzes ni datos internos, y de la audiencia solo ve su propia empresa.
   */
  function forViewer(actor, course) {
    if (actor.role === 'Developer' || canManageCourse(actor, course)) return course;
    const { created_by: _author, owner_company_id: _owner, creation_key: _key, ...visible } = course;
    return {
      ...visible,
      audience_company_ids: (course.audience_company_ids || []).filter(companyId => companyId === actor.company_id),
      ...(visible.content_blocks ? { content_blocks: hideQuizAnswers(visible.content_blocks) } : {}),
    };
  }

  /** Lectura de un curso desde la gestión (ver, o abrir para editar si se puede). */
  async function viewCourse(actor, id) {
    const course = forViewer(actor, await readCourse(actor, id));
    const [named] = await withCompanyNames([course]);
    return { ...named, ...(await recipientsOf(actor, course)) };
  }

  /**
   * Un curso listo para volver a guardarlo entero (cambiar solo su estado o su contenido): con los destinatarios actuales.
   * Sin ellos, guardar un curso no listado los reemplazaba por listas vacías: archivarlo borraba a quienes lo recibían y
   * publicarlo fallaba con RECIPIENTS_REQUIRED.
   */
  async function readForResave(actor, id) {
    const course = await readCourse(actor, id, { manage: true });
    return { ...course, ...(await recipientsOf(actor, course)) };
  }

  /** Con quién comparte su admin un curso no listado (solo lo ve quien puede editarlo). */
  async function recipientsOf(actor, course) {
    if (!course.unlisted || !course.owner_company_id || !canManageCourse(actor, course)) return {};
    return recipientsFor(course.id, course.owner_company_id);
  }

  /** Personas y grupos de una empresa que reciben un curso no listado (por empresa). */
  async function recipientsFor(courseId, companyId) {
    const { data, error } = await db.from('course_recipients').select('user_id,group_id').eq('course_id', courseId).eq('company_id', companyId);
    if (error) throw error;
    return {
      recipient_user_ids: (data || []).map(row => row.user_id).filter(Boolean),
      recipient_group_ids: (data || []).map(row => row.group_id).filter(Boolean),
    };
  }

  async function withCompanyNames(courses) {
    const ids = [...new Set(courses.map(course => course.owner_company_id).filter(Boolean))];
    if (!ids.length) return courses;
    const names = new Map();
    for (let index = 0; index < ids.length; index += 100) {
      const { data, error } = await db.from('companies').select('id,name').in('id', ids.slice(index, index + 100));
      if (error) throw error;
      for (const company of data || []) names.set(company.id, company.name);
    }
    return courses.map(course => course.owner_company_id ? { ...course, company_name: names.get(course.owner_company_id) || null } : course);
  }

  async function list(actor) {
    const filter = `created_by.eq.${actor.id},and(status.neq.draft,owner_company_id.eq.${actor.company_id}),and(status.eq.published,visibility.eq.global),and(status.eq.published,audience_company_ids.cs.{${actor.company_id}})`;
    // Por páginas y con orden estable: la API corta en 1000 filas y dejaría cursos fuera sin avisar.
    const data = await fetchAllPages(() => {
      let query = db.from('course_catalog').select(COURSE_LIST_COLUMNS);
      if (actor.role !== 'Developer') query = query.or(filter);
      return query.order('created_at', { ascending: false }).order('id');
    });
    // El admin ve cómo llega cada curso publicado a su gente: los suyos, por el curso; los ajenos, por lo que eligió.
    const modes = actor.role === 'Admin' ? await companyAccessModes(db, actor.company_id) : null;
    const visible = data.filter(course => canReadCourse(actor, course)).map(course => {
      const item = presentCourse(actor, forViewer(actor, course));
      return modes && course.status === 'published' ? { ...item, access_mode: effectiveAccessMode(course, actor.company_id, modes) } : item;
    });
    return withCompanyNames(visible);
  }

  async function context(actor) {
    const companies = await fetchAllPages(() => {
      let query = db.from('companies').select('id, name, course_creation_limit, diagnostic_exam_due_days').order('name').order('id');
      if (actor.role !== 'Developer') query = query.eq('id', actor.company_id);
      return query;
    });
    const usage = new Map();
    if (actor.role === 'Developer') {
      const owned = await fetchAllPages(() => db.from('courses').select('owner_company_id').not('owner_company_id', 'is', null).order('id'));
      for (const course of owned) usage.set(course.owner_company_id, (usage.get(course.owner_company_id) || 0) + 1);
    } else if (actor.company_id) {
      const { count, error } = await db.from('courses').select('id', { count: 'exact', head: true }).eq('owner_company_id', actor.company_id);
      if (error) throw error;
      usage.set(actor.company_id, count);
    }
    const counts = companies.map(item => ({ ...item, used: usage.get(item.id) || 0 }));
    const quota = counts.find(item => item.id === actor.company_id);
    let legacyDrafts = 0;
    if (actor.role === 'Developer') {
      const { count, error: legacyError } = await db.from('courses').select('id', { count: 'exact', head: true }).eq('status', 'draft').is('created_by', null);
      if (legacyError) throw legacyError;
      legacyDrafts = count;
    }
    return {
      role: actor.role, companies: counts,
      legacy_drafts: legacyDrafts,
      company_name: quota?.name || null,
      quota: quota ? { limit: quota.course_creation_limit, used: quota.used } : null,
      due_policy: actor.role === 'Admin' ? { exam_days: quota?.diagnostic_exam_due_days ?? null } : undefined,
      can_create: actor.role === 'Developer' || Boolean(quota && quota.used < quota.course_creation_limit),
    };
  }

  async function searchCompanies(actor, search) {
    let query = db.from('companies').select('id,name').order('name').limit(31);
    if (actor.role !== 'Developer') query = query.eq('id', actor.company_id);
    if (search) query = query.ilike('name', `%${search.replace(/[\\%_]/g, '\\$&')}%`);
    const { data, error } = await query;
    if (error) throw error;
    return { items: (data || []).slice(0, 30), has_more: (data || []).length > 30 };
  }

  async function lookupCompanies(actor, ids) {
    if (!ids.length) return [];
    let query = db.from('companies').select('id,name').in('id', ids);
    if (actor.role !== 'Developer') query = query.eq('id', actor.company_id);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function save(actor, rawInput, id) {
    let previous;
    if (id) previous = await readCourse(actor, id, { manage: true });
    // Editar sin mandar estado, duración, plazo o audiencia los conserva (el esquema los reiniciaba: un curso publicado volvía a borrador).
    const keep = previous ? { status: previous.status, duration_hours: Number(previous.duration_hours) || 0, due_days: previous.due_days ?? null, audience_company_ids: previous.audience_company_ids ?? [] } : {};
    const parsed = courseInputSchema.safeParse({ ...keep, ...rawInput });
    if (!parsed.success) throw statusError(400, 'INVALID_COURSE', 'Revisa título, descripción, competencias y contenido del curso.');
    const input = validatePublication(actor, parsed.data, { previous });
    // El texto enriquecido se sanea al guardar, igual que en el resto de rutas de cursos.
    input.content_blocks = sanitizeContentBlocks(input.content_blocks);
    const skillQuery = db.from('skills').select('id,name');
    const { data: skills, error: skillError } = await (input.skill_ids ? skillQuery.in('id', input.skill_ids) : skillQuery.in('name', input.competencies));
    if (skillError) throw skillError;
    if (skills.length !== (input.skill_ids?.length || new Set(input.competencies).size)) {
      throw statusError(400, 'AMBIGUOUS_COMPETENCIES', 'Una competencia no existe o tiene un nombre duplicado. Clarity debe revisar la taxonomía antes de vincularla al curso.');
    }
    input.skill_ids = skills.map(skill => skill.id);
    input.competencies = skills.map(skill => skill.name);
    if (!id && !input.creation_key) throw statusError(400, 'CREATION_KEY_REQUIRED', 'Recarga el formulario antes de crear un curso.');
    if (previous && previous.status !== 'draft' && input.status === 'draft' && previous.created_by !== actor.id && actor.role !== 'Developer') {
      throw statusError(403, 'DRAFT_OWNER_REQUIRED', 'Solo el creador puede volver este curso a borrador.');
    }
    if (input.audience_company_ids.length) {
      for (let index = 0; index < input.audience_company_ids.length; index += 100) {
        const batch = input.audience_company_ids.slice(index, index + 100);
        const { data, error } = await db.from('companies').select('id').in('id', batch);
        if (error) throw error;
        if (data.length !== batch.length) throw statusError(400, 'INVALID_AUDIENCE', 'Una organización seleccionada ya no está disponible.');
      }
    }
    const { recipient_user_ids: recipientUsers, recipient_group_ids: recipientGroups, ...courseInput } = input;
    // Antes de guardar: si no, un destinatario inválido respondía 400 pero el curso ya quedaba guardado.
    if (actor.role === 'Admin') await assertRecipientsAvailable(db, id ? previous.owner_company_id : actor.company_id, recipientUsers, recipientGroups);
    const { data, error } = await db.rpc('save_managed_course', {
      p_course_id: id || null, p_actor_id: actor.id, p_actor_role: actor.role,
      p_owner_company_id: id ? previous.owner_company_id : actor.role === 'Admin' ? actor.company_id : null,
      p_input: courseInput,
    });
    if (error) throw error;
    // La función devuelve la fila de `courses`: sus competencias y empresas destino son las que se acaban de guardar.
    const saved = { ...data, competencies: input.competencies, skill_ids: input.skill_ids, audience_company_ids: input.audience_company_ids };
    courseContentChanged(data.id);
    // Quién recibe un curso no listado. Lo decide el admin de la empresa; si Developer edita el curso, no se toca.
    if (actor.role === 'Admin' && data.owner_company_id) {
      const { error: recipientsError } = await db.rpc('set_course_recipients', {
        p_course_id: data.id, p_company_id: data.owner_company_id, p_user_ids: recipientUsers, p_group_ids: recipientGroups,
      });
      if (recipientsError) {
        if (recipientsError.message?.includes('RECIPIENTS_INVALID')) throw statusError(400, 'RECIPIENTS_INVALID', RECIPIENTS_MESSAGE);
        throw recipientsError;
      }
    }
    // Primero se asigna a quienes deben tenerlo (obligatorio o no listado), con el plazo del curso;
    // así un curso no listado también resuelve las necesidades diagnósticas de quienes lo recibieron.
    let assigned = 0;
    if (data.status === 'published' && (data.mandatory || data.unlisted)) {
      const { data: count, error: assignError } = await db.rpc('assign_mandatory_course', { p_course_id: data.id });
      if (assignError) throw assignError;
      assigned = Number(count) || 0;
    }
    // Publicar no solo añade contenido al catálogo: puede resolver una
    // necesidad abierta de una empresa. El RPC es idempotente y asigna el
    // curso a las personas afectadas inmediatamente cuando corresponde.
    if (data.status === 'published') {
      const { error: fulfillmentError } = await db.rpc('fulfill_learning_content_needs', { p_course_id: data.id });
      if (fulfillmentError) throw fulfillmentError;
    }
    // Quien entre después a la empresa o a un grupo lo recibe al abrir su catálogo (learningService).
    return { ...presentCourse(actor, saved), assigned_now: assigned };
  }

  async function listContentNeeds(actor) {
    if (actor.role !== 'Developer') throw statusError(403, 'CONTENT_NEEDS_FORBIDDEN', 'Solo Developer puede consultar las necesidades de contenido.');
    const { data, error } = await db.from('learning_content_needs')
      .select('id, skill_id, company_id, user_id, source, due_at, created_at, companies(name), skills(name)')
      .eq('status', 'open')
      .order('created_at', { ascending: true })
      .limit(2000);
    if (error) throw error;
    return groupContentNeeds(data || []);
  }

  /**
   * Lo que se perdería al borrar el curso: cuántas personas lo tienen (en curso y terminado). La pantalla
   * lo muestra antes de confirmar y ofrece archivarlo en su lugar. Solo quien puede gestionar el curso.
   */
  async function deletionImpact(actor, id) {
    const course = await readCourse(actor, id, { manage: true });
    const { data, error } = await db.from('learning_enrollments').select('status').eq('course_id', id);
    if (error) throw error;
    const rows = data ?? [];
    const completed = rows.filter(row => row.status === 'completed').length;
    return { status: course.status, enrollments: rows.length, completed, inProgress: rows.length - completed };
  }

  async function remove(actor, id) {
    await readCourse(actor, id, { manage: true });
    const { error } = await db.rpc('delete_managed_course', { p_course_id: id, p_actor_id: actor.id, p_actor_role: actor.role, p_company_id: actor.company_id });
    if (error) throw error;
    courseContentChanged(id);
    return { message: 'Curso eliminado correctamente.' };
  }

  async function setLimit(actor, companyId, limit) {
    if (actor.role !== 'Developer') throw statusError(403, 'LIMIT_FORBIDDEN', 'Solo Developer puede modificar los cupos.');
    const { data, error } = await db.from('companies').update({ course_creation_limit: limit }).eq('id', companyId).select('id, course_creation_limit').maybeSingle();
    if (error) throw error;
    if (!data) throw statusError(404, 'COMPANY_NOT_FOUND', 'La empresa ya no está disponible.');
    return data;
  }

  /**
   * Plazo del examen diagnóstico de la empresa (lo define su administrador; `null` = sin plazo), contado desde que
   * el examen quedó disponible. El plazo de los cursos ya no es de la empresa: lo trae cada curso.
   */
  async function setDuePolicy(actor, { exam_days: examDays }) {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'DUE_POLICY_FORBIDDEN', 'Solo el administrador de la empresa define el plazo del examen diagnóstico.');
    const { data, error } = await db.from('companies').update({ diagnostic_exam_due_days: examDays }).eq('id', actor.company_id).select('diagnostic_exam_due_days').maybeSingle();
    if (error) throw error;
    if (!data) throw statusError(404, 'COMPANY_NOT_FOUND', 'La empresa ya no está disponible.');
    return { exam_days: data.diagnostic_exam_due_days };
  }

  /**
   * Acceso de la empresa a un curso que no es suyo (de Clarity o de un proveedor): su admin decide si es sugerencia,
   * obligatorio para todos o no listado para personas y grupos. No puede editarlo, borrarlo ni cambiar su plazo,
   * que define quien lo creó. Sus cursos propios se comparten desde el propio curso.
   */
  async function readForAccess(actor, id) {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'ACCESS_FORBIDDEN', 'El acceso a un curso lo decide el administrador de cada empresa.');
    const course = await readCourse(actor, id);
    if (course.status !== 'published') throw statusError(404, 'COURSE_NOT_FOUND', 'El curso ya no está publicado.');
    if (course.owner_company_id === actor.company_id) {
      throw statusError(409, 'ACCESS_OWN_COURSE', 'Este curso es de tu organización: elige cómo se comparte al editarlo.');
    }
    return course;
  }

  async function getAccess(actor, id) {
    const course = await readForAccess(actor, id);
    const modes = await companyAccessModes(db, actor.company_id);
    return {
      course_id: course.id,
      mode: effectiveAccessMode(course, actor.company_id, modes),
      due_days: course.due_days ?? null,
      ...(await recipientsFor(course.id, actor.company_id)),
    };
  }

  async function setAccess(actor, id, rawInput) {
    const parsed = accessSchema.safeParse(rawInput);
    if (!parsed.success) throw statusError(400, 'INVALID_ACCESS', 'Elige cómo llega el curso a tu organización.');
    const { mode, recipient_user_ids: userIds, recipient_group_ids: groupIds } = parsed.data;
    if (mode === 'unlisted' && !userIds.length && !groupIds.length) {
      throw statusError(400, 'RECIPIENTS_REQUIRED', 'Elige al menos una persona o un grupo para compartir el curso no listado.');
    }
    await readForAccess(actor, id);
    const { data, error } = await db.rpc('set_company_course_access', {
      p_course_id: id, p_company_id: actor.company_id, p_actor_id: actor.id, p_mode: mode,
      p_user_ids: mode === 'unlisted' ? userIds : [], p_group_ids: mode === 'unlisted' ? groupIds : [],
    });
    if (error) {
      if (error.message?.includes('RECIPIENTS_INVALID')) throw statusError(400, 'RECIPIENTS_INVALID', RECIPIENTS_MESSAGE);
      if (error.message?.includes('RECIPIENTS_REQUIRED')) throw statusError(400, 'RECIPIENTS_REQUIRED', 'Elige al menos una persona o un grupo para compartir el curso no listado.');
      if (error.message?.includes('ACCESS_OWN_COURSE')) throw statusError(409, 'ACCESS_OWN_COURSE', 'Este curso es de tu organización: elige cómo se comparte al editarlo.');
      throw error;
    }
    return { ...(await getAccess(actor, id)), assigned_now: Number(data) || 0 };
  }

  /** Competencias del catálogo (para elegir las de un curso). */
  async function taxonomy() {
    const { data, error } = await db.from('skills').select('id, skill:name, subcategory:skill_subcategories(category:skill_categories(name))').order('name');
    if (error) throw error;
    return data.map(({ subcategory, ...item }) => ({ ...item, category: subcategory?.category?.name ?? null }));
  }

  /** Los cursos de un proveedor se rigen por su flujo de revisión, no por el de gestión de empresas. */
  async function isProviderCourse(id) {
    const { data } = await db.from('courses').select('provider_id').eq('id', id).maybeSingle();
    return Boolean(data?.provider_id);
  }

  /**
   * El administrador pide ampliar el cupo de cursos: queda como un ticket (la clave evita duplicarlo si se
   * repite el envío) y el equipo de Clarity recibe el aviso como con cualquier otro ticket. El correo sale en
   * segundo plano: si falla, el ticket ya está guardado.
   */
  async function requestQuota(actor, input) {
    if (actor.role !== 'Admin') throw statusError(403, 'REQUEST_FORBIDDEN', 'Esta solicitud corresponde al administrador de empresa.');
    const parsed = z.object({ message: z.string().trim().min(10).max(1500), request_key: uuidSchema }).safeParse(input);
    if (!parsed.success) throw statusError(400, 'INVALID_REQUEST', 'Describe tu solicitud entre 10 y 1500 caracteres.');
    const { data, error } = await db.rpc('request_course_quota', {
      p_request_key: parsed.data.request_key, p_actor_id: actor.id, p_company_id: actor.company_id, p_message: parsed.data.message,
    });
    if (error) throw error;
    const fail = cause => console.error('[courses] no se pudo avisar del ticket de cupo:', cause);
    db.from('support_tickets').select('*, users(full_name, email), companies(name)').eq('id', data).maybeSingle()
      .then(({ data: ticket }) => (ticket ? notify({ kind: 'created', ticket }) : undefined))
      .catch(fail);
    return { id: data };
  }

  return { list, context, searchCompanies, lookupCompanies, save, remove, deletionImpact, setLimit, setDuePolicy, readCourse, readForResave, viewCourse, getAccess, setAccess, listContentNeeds, taxonomy, isProviderCourse, requestQuota };
}
