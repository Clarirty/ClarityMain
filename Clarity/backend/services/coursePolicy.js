import { z } from 'zod';
import { statusError } from '../utils/httpErrors.js';
import { uuidSchema } from '../validations/ids.js';
const companyIds = z.array(uuidSchema).transform(ids => [...new Set(ids)]);
const quizQuestion = z.object({
  question: z.string().max(5000),
  options: z.array(z.string().max(2000)).min(2).max(10),
  correctIndex: z.number().int().nonnegative(),
}).refine(question => question.correctIndex < question.options.length);
const blockShape = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  type: z.enum(['rich_text', 'video', 'quiz']),
  title: z.string().max(300).optional(),
  order: z.number().int().nonnegative().optional(),
  data: z.record(z.string(), z.unknown()),
});
const checkBlock = (block, context) => {
  if (block.type === 'quiz' && !z.array(quizQuestion).max(100).safeParse(block.data.questions).success) {
    context.addIssue({ code: 'custom', message: 'Revisa las preguntas y las opciones de los quizzes.' });
  }
  if (block.type === 'rich_text' && typeof block.data.text !== 'string') context.addIssue({ code: 'custom', message: 'La lectura debe contener texto.' });
  // Un video sin enlace es un borrador; con enlace, tiene que ser http(s): el visor lo abre tal cual.
  const url = block.data.url;
  if (block.type === 'video' && url !== undefined && url !== null && url !== '' && !(typeof url === 'string' && /^https?:\/\/\S+$/i.test(url.trim()))) {
    context.addIssue({ code: 'custom', message: 'El enlace del video debe empezar por http:// o https://.' });
  }
};
const courseBlock = blockShape.superRefine(checkBlock);
/** Mismas reglas, pero conserva los campos extra del bloque: lo usan los cursos de proveedor y del equipo. */
export const looseCourseBlock = blockShape.passthrough().superRefine(checkBlock);

/**
 * ¿Algún bloque está a medias? Lectura sin texto (ni imagen), quiz sin preguntas o con preguntas/opciones vacías,
 * video sin enlace http(s). Un borrador puede tenerlos; publicar o enviar a revisión, no.
 */
export const hasIncompleteBlocks = blocks => (blocks || []).some(block => {
  const data = block?.data ?? {};
  if (block?.type === 'rich_text') return !String(data.text ?? '').replace(/<[^>]*>/g, '').trim() && !/<img\s/i.test(data.text || '');
  if (block?.type === 'quiz') return !data.questions?.length || data.questions.some(question => !question.question?.trim() || question.options?.some(option => !option?.trim()));
  if (block?.type === 'video') { try { return !['https:', 'http:'].includes(new URL(data.url).protocol); } catch { return true; } }
  return true;
});

export const courseInputSchema = z.object({
  creation_key: uuidSchema.optional(),
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(300),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  visibility: z.enum(['public', 'global']).default('public'),
  audience_company_ids: companyIds.default([]),
  skill_ids: z.array(uuidSchema).min(1).max(3).optional(),
  competencies: z.array(z.string().trim().min(1).max(150)).min(1).max(3),
  content_blocks: z.array(courseBlock).max(150).default([]),
  duration_hours: z.number().finite().min(0).max(10000).default(0),
  thumbnail_url: z.string().max(7_000_000).nullable().optional(),
  // Plazo para completarlo desde que se asigna (cualquier asignación). null = no vence. Script 0037.
  due_days: z.number().int().min(1).max(365).nullable().default(null),
  // Obligatorio para toda la empresa dueña del curso. Solo lo decide su admin (validatePublication).
  mandatory: z.boolean().default(false),
  // No listado: no aparece en el catálogo; solo lo reciben las personas y grupos elegidos.
  unlisted: z.boolean().default(false),
  recipient_user_ids: z.array(uuidSchema).max(1000).default([]).transform(ids => [...new Set(ids)]),
  recipient_group_ids: z.array(uuidSchema).max(200).default([]).transform(ids => [...new Set(ids)]),
});


export function canManageCourse(actor, course) {
  if (actor.role === 'Developer') return true;
  // Los cursos de un proveedor se editan y revisan por su propio flujo (courseReviewService).
  if (course.provider_id) return false;
  if (course.status === 'draft') return course.created_by === actor.id;
  return actor.role === 'Developer' || (
    actor.role === 'Admin' && Boolean(actor.company_id) && course.owner_company_id === actor.company_id &&
    course.visibility === 'public' && (course.audience_company_ids || []).every(id => id === actor.company_id)
  );
}

export function canReadCourse(actor, course) {
  // El equipo de Clarity gestiona el catálogo entero, incluidos los borradores.
  if (actor.role === 'Developer') return true;
  if (course.status === 'draft') return course.created_by === actor.id;
  if (canManageCourse(actor, course)) return true;
  return course.status === 'published' && (
    course.visibility === 'global' || (Boolean(actor.company_id) && course.audience_company_ids?.includes(actor.company_id))
  );
}

// `previous`: el curso guardado. Si es de una empresa y lo edita Developer, se respeta cómo lo compartió su admin.
export function validatePublication(actor, input, { previous = null } = {}) {
  const companyCourse = Boolean(previous?.owner_company_id);
  if (actor.role === 'Developer' && companyCourse) {
    input.mandatory = Boolean(previous.mandatory);
    input.unlisted = Boolean(previous.unlisted);
  }
  if (actor.role === 'Admin' && input.status === 'draft') {
    input.visibility = 'public';
    input.audience_company_ids = actor.company_id ? [actor.company_id] : [];
  }
  if (actor.role !== 'Developer' && input.visibility === 'global') {
    throw statusError(403, 'GLOBAL_REQUIRES_DEVELOPER', 'Solo Developer puede publicar cursos globales.');
  }
  if (actor.role !== 'Developer' && input.audience_company_ids.some(id => id !== actor.company_id)) {
    throw statusError(403, 'AUDIENCE_FORBIDDEN', 'Solo puedes compartir cursos con tu empresa.');
  }
  if (input.status === 'published' && input.visibility === 'public' && !input.audience_company_ids.length) {
    throw statusError(400, 'AUDIENCE_REQUIRED', 'Selecciona al menos una organización para publicar el curso.');
  }
  if (input.status === 'published' && !input.content_blocks.length) {
    throw statusError(400, 'CONTENT_REQUIRED', 'Añade contenido antes de publicar el curso.');
  }
  if (input.status === 'published' && hasIncompleteBlocks(input.content_blocks)) throw statusError(400, 'INCOMPLETE_CONTENT', 'Completa las lecturas, videos y preguntas antes de publicar. Puedes guardar un borrador mientras los preparas.');
  // Todo curso publicado lleva plazo, sea sugerencia u obligatorio: es lo que se da al asignarlo. El borrador puede no tenerlo.
  if (input.status === 'published' && !input.due_days) {
    throw statusError(400, 'DUE_DAYS_REQUIRED', 'Define el plazo para completar el curso (de 1 a 365 días) antes de publicarlo.');
  }
  if (input.visibility === 'global') input.audience_company_ids = [];
  // Clarity (Developer) y los proveedores publican siempre como sugerencia, globales o para empresas elegidas: cada
  // admin decide después cómo llega a su gente. Solo el curso propio de una empresa guarda aquí su
  // modo, y lo elige su admin. El único obligatorio automático es el del examen diagnóstico.
  // No listado excluye "obligatorio para todos".
  if (input.visibility === 'global' || (actor.role === 'Developer' && !companyCourse)) {
    input.mandatory = false;
    input.unlisted = false;
  } else if (input.unlisted) {
    input.mandatory = false;
  }
  if (!input.unlisted) {
    input.recipient_user_ids = [];
    input.recipient_group_ids = [];
  } else if (input.status === 'published' && actor.role === 'Admin' && !input.recipient_user_ids.length && !input.recipient_group_ids.length) {
    throw statusError(400, 'RECIPIENTS_REQUIRED', 'Elige al menos una persona o un grupo para compartir el curso no listado.');
  }
  return input;
}

export function presentCourse(actor, course) {
  return { ...course, can_manage: canManageCourse(actor, course) };
}

export function translateCourseError(error) {
  if (error.message?.includes('INVALID_COMPETENCIES')) return statusError(400, 'INVALID_COMPETENCIES', 'Selecciona competencias existentes en el catálogo de Clarity.');
  if (error.message?.includes('COURSE_FORBIDDEN')) return statusError(403, 'COURSE_FORBIDDEN', 'Ya no tienes permiso para modificar este curso.');
  if (error.message?.includes('COURSE_NOT_FOUND')) return statusError(404, 'COURSE_NOT_FOUND', 'El curso ya no está disponible.');
  if (error.message?.includes('COURSE_LIMIT_REACHED')) {
    return statusError(409, 'COURSE_LIMIT_REACHED', 'Alcanzaste el límite de cursos de tu empresa. Contacta a Clarity para ampliar tu capacidad.');
  }
  if (error.message?.includes('AUDIENCE_REQUIRED')) return statusError(400, 'AUDIENCE_REQUIRED', 'Selecciona al menos una organización para publicar el curso.');
  if (error.message?.includes('INVALID_AUDIENCE')) return statusError(400, 'INVALID_AUDIENCE', 'Una organización seleccionada ya no está disponible.');
  return error;
}
