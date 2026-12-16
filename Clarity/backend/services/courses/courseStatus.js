import { supabase } from '../../config/supabase.js';
import { HttpError } from '../../utils/httpErrors.js';
import { fulfillNeedsAfterPublish } from '../learningAssignmentService.js';

// Estado de publicación de un curso y decisión de la revisión de un proveedor.

/**
 * Actualiza el estado de publicación de un curso
 */
export const updateCourseStatus = async (id, status) => {
  const updates = { status };
  if (status === 'published') {
    // Un curso de proveedor solo se publica después de que Clarity lo aprobó
    // (ver reviewCourse); si no, publicarlo a mano se saltaría la revisión.
    const { data: course, error: lookupError } = await supabase
      .from('courses')
      .select('provider_id, review_status')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (course?.provider_id && course.review_status !== 'approved') {
      throw new HttpError(409, 'Este curso es de un proveedor y todavía no está aprobado. Apruébalo desde la revisión.');
    }
    updates.published_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from('courses')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  if (status === 'published') await fulfillNeedsAfterPublish(id);
  return data;
};

/**
 * Revisión de un curso de proveedor por el equipo de Clarity. Solo se revisa
 * lo que está `in_review`. Aprobar lo publica (llega a las empresas); rechazar
 * lo devuelve al proveedor, que lo corrige y lo vuelve a enviar, con el motivo.
 *
 * @param {string} id
 * @param {'approved' | 'rejected'} decision
 * @param {string} [notes] obligatorio al rechazar
 */
const SAFE_REVIEWER_ID = /^[\w-]{1,64}$/;

export const reviewCourse = async (id, decision, notes, reviewerId) => {
  // Al decidir, la revisión deja de estar "tomada" por alguien.
  const noClaim = { review_claimed_by: null, review_claimed_at: null };
  const updates =
    decision === 'approved'
      ? { review_status: 'approved', review_notes: null, status: 'published', visibility: 'global', published_at: new Date().toISOString(), ...noClaim }
      : { review_status: 'rejected', review_notes: notes, status: 'draft', ...noClaim };

  // El filtro por `in_review` va en la propia actualización: si el curso ya fue
  // revisado (o el proveedor lo retiró) no se pisa nada y se responde 409.
  // Si alguien tomó la revisión, solo esa persona puede decidirla. El filtro va en
  // la propia escritura para que no dependa de una lectura que pudo quedar vieja.
  // El id se interpola en el filtro, por eso solo se acepta si tiene forma de id.
  const claimed = supabase.from('courses').update(updates).eq('id', id).eq('review_status', 'in_review');
  const { data, error } = await (SAFE_REVIEWER_ID.test(reviewerId ?? '')
    ? claimed.or(`review_claimed_by.is.null,review_claimed_by.eq.${reviewerId}`)
    : claimed.is('review_claimed_by', null)
  )
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    const conflict = new Error('Este curso ya no está pendiente de revisión.');
    conflict.status = 409;
    throw conflict;
  }

  // Una versión nueva aprobada reemplaza a la anterior: la anterior se archiva
  // (deja de estar publicada) pero sigue existiendo, con su historial.
  if (decision === 'approved' && data.parent_course_id) {
    const { error: archiveError } = await supabase.from('courses').update({ status: 'archived' }).eq('id', data.parent_course_id);
    if (archiveError) console.error('No se pudo archivar la versión anterior del curso:', archiveError);
  }
  return data;
};
