import { supabase } from '../config/supabase.js';
import { CARGO_COLUMN } from './people/userPosition.js';
import { fetchAllPages } from '../utils/fetchAllPages.js';

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

export function createCompanyAssignmentService(db = supabase) {
  async function companySettings(actor) {
    const { data: company, error } = await db.from('companies').select('admins_train')
      .eq('id', actor.company_id).maybeSingle();
    if (error || !company) throw fail(500, 'ASSIGNMENT_COMPANY_ERROR', 'No pudimos cargar la configuración de tu empresa.');
    return { adminsTrain: Boolean(company.admins_train) };
  }

  async function people(actor, adminsTrain) {
    return fetchAllPages(() => {
      const query = db.from('users').select(`id,full_name,email,role,${CARGO_COLUMN}`)
        .eq('company_id', actor.company_id).eq('status', 'active');
      return (adminsTrain ? query.in('role', ['Usuario', 'Admin']) : query.eq('role', 'Usuario')).order('id');
    });
  }

  // Grupos de la empresa con sus integrantes.
  async function groups(actor) {
    const { data, error } = await db.from('company_groups').select('id,name,company_group_members(user_id)')
      .eq('company_id', actor.company_id).order('name');
    if (error) throw error;
    return (data || []).map(group => ({ id: group.id, name: group.name, member_ids: (group.company_group_members || []).map(member => member.user_id) }));
  }

  /**
   * Personas que se capacitan y grupos de la empresa: entre ellos elige su admin a quién compartir un curso no
   * listado (el suyo o uno de Clarity). Cómo llega cada curso se decide en el propio curso.
   */
  async function options(actor) {
    const settings = await companySettings(actor);
    const [members, companyGroups] = await Promise.all([people(actor, settings.adminsTrain), groups(actor)]);
    return { people: members, groups: companyGroups, ...settings };
  }

  return { options };
}
