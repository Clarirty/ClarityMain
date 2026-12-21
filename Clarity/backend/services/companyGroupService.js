import { supabase } from '../config/supabase.js';

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

/**
 * Grupos de personas de una empresa, p. ej. "Recursos Humanos". Los arma su admin en Equipo y los usa
 * para compartir cursos no listados. Quien entra a un grupo recibe enseguida los cursos no listados del grupo.
 */
export function createCompanyGroupService(db = supabase) {
  const present = group => ({ id: group.id, name: group.name, member_ids: (group.company_group_members || []).map(member => member.user_id) });

  function translate(error) {
    if (error.code === '23505') return fail(409, 'GROUP_NAME_TAKEN', 'Ya existe un grupo con ese nombre.');
    // Excepciones de save_company_group (script 0001).
    if (error.message?.includes('GROUP_INVALID_MEMBERS')) return fail(400, 'GROUP_INVALID_MEMBERS', 'Una de las personas elegidas ya no está activa en la empresa.');
    if (error.message?.includes('GROUP_NOT_FOUND')) return fail(404, 'GROUP_NOT_FOUND', 'Ese grupo ya no existe.');
    return error;
  }

  async function list(actor) {
    const { data, error } = await db.from('company_groups').select('id,name,company_group_members(user_id)')
      .eq('company_id', actor.company_id).order('name');
    if (error) throw translate(error);
    return { groups: (data || []).map(present) };
  }

  async function ownGroup(actor, id) {
    const { data, error } = await db.from('company_groups').select('id').eq('id', id).eq('company_id', actor.company_id).maybeSingle();
    if (error) throw translate(error);
    if (!data) throw fail(404, 'GROUP_NOT_FOUND', 'Ese grupo ya no existe.');
  }

  // Quienes entran al grupo reciben ya los cursos no listados que comparte. Si falla, igual los reciben al abrir
  // su catálogo: no se pierde el grupo guardado.
  async function syncCourses(actor, userIds) {
    for (const userId of userIds) {
      const { error } = await db.rpc('sync_mandatory_courses', { p_user_id: userId, p_company_id: actor.company_id });
      if (error) console.error('[groups] no se pudieron asignar los cursos del grupo:', error.message);
    }
  }

  /**
   * Crear o editar el grupo y reemplazar sus miembros ocurre en una sola transacción (save_company_group): si algo
   * falla no queda un grupo vacío, y dos ediciones a la vez no mezclan miembros. La función también valida que las
   * personas sean activas y de la empresa.
   */
  async function save(actor, groupId, { name, userIds }) {
    const { data, error } = await db.rpc('save_company_group', {
      p_company_id: actor.company_id, p_group_id: groupId, p_name: name.trim(), p_user_ids: [...new Set(userIds)], p_actor_id: actor.id,
    });
    if (error) throw translate(error);
    await syncCourses(actor, data.added);
    return (await list(actor)).groups.find(group => group.id === data.id);
  }

  const create = (actor, input) => save(actor, null, input);
  const update = (actor, id, input) => save(actor, id, input);

  /** Borrar un grupo no quita los cursos ya asignados: cada persona conserva su avance. */
  async function remove(actor, id) {
    await ownGroup(actor, id);
    const { error } = await db.from('company_groups').delete().eq('id', id).eq('company_id', actor.company_id);
    if (error) throw translate(error);
    return { id };
  }

  return { list, create, update, remove };
}
