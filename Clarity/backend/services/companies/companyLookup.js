import { supabase } from '../../config/supabase.js';

/**
 * Id de la empresa (`companies.id`) que corresponde a una organización de WorkOS, o null si no existe.
 * Las pantallas y WorkOS hablan de organizaciones; las tablas de la empresa se relacionan por `company_id`.
 */
export async function findCompanyId(organizationId, db = supabase) {
  if (!organizationId) return null;
  const { data, error } = await db.from('companies').select('id').eq('workos_organization_id', organizationId).maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}
