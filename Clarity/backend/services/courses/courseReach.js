/**
 * A qué empresas llega un curso (igual que course_reaches_company en la base): a todas si es global, a su empresa
 * dueña y a las que tiene como destino (course_audiences). Se lee de la vista course_catalog.
 */
export const reachesCompanyFilter = companyId =>
  `visibility.eq.global,owner_company_id.eq.${companyId},audience_company_ids.cs.{${companyId}}`;

export function courseReachesCompany(course, companyId) {
  return Boolean(companyId) && (
    course.visibility === 'global' || course.owner_company_id === companyId || Boolean(course.audience_company_ids?.includes(companyId))
  );
}
