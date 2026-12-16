/**
 * Cómo llega cada curso a una empresa: `suggested` (en el catálogo), `mandatory` (asignado a todas
 * sus personas) o `unlisted` (solo a las personas y grupos que eligió su admin).
 *  - Curso propio de la empresa: lo dicen sus campos `mandatory` y `unlisted`.
 *  - Curso de Clarity o de un proveedor: lo decide el admin de cada empresa (course_company_access). Por defecto,
 *    sugerencia.
 */
export const ACCESS_MODES = ['suggested', 'mandatory', 'unlisted'];

/** Modos que la empresa eligió para cursos ajenos. */
export async function companyAccessModes(db, companyId) {
  if (!companyId) return new Map();
  const { data, error } = await db.from('course_company_access').select('course_id,mode').eq('company_id', companyId);
  if (error) throw error;
  return new Map((data || []).map(row => [row.course_id, row.mode]));
}

export function effectiveAccessMode(course, companyId, modes) {
  if (course.owner_company_id && course.owner_company_id === companyId) {
    if (course.unlisted) return 'unlisted';
    return course.mandatory ? 'mandatory' : 'suggested';
  }
  return modes.get(course.id) || 'suggested';
}
