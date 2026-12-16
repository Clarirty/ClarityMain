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

  /** Solo personas activas de la empresa (sin cuentas de Developer). */
  async function checkMembers(actor, userIds) {
    if (!userIds.length) return;
    const { data, error } = await db.from('users').select('id').in('id', userIds)
      .eq('company_id', actor.company_id).eq('status', 'active').in('role', ['Usuario', 'Admin']);
    if (error) throw error;
    if ((data || []).length !== userIds.length) throw fail(400, 'GROUP_INVALID_MEMBERS', 'Una de las personas elegidas ya no está activa en la empresa.');
  }

  // Quienes entran al grupo reciben ya los cursos no listados que comparte. Si falla, igual los reciben al abrir
  // su catálogo: no se pierde el grupo guardado.
  async function syncCourses(actor, userIds) {
    for (const userId of userIds) {
      const { error } = await db.rpc('sync_mandatory_courses', { p_user_id: userId, p_company_id: actor.company_id });
      if (error) console.error('[groups] no se pudieron asignar los cursos del grupo:', error.message);
    }
  }

  async function setMembers(actor, groupId, userIds) {
    const { data: current, error } = await db.from('company_group_members').select('user_id').eq('group_id', groupId);
    if (error) throw translate(error);
    const before = new Set((current || []).map(member => member.user_id));
    const wanted = new Set(userIds);
    const removed = [...before].filter(id => !wanted.has(id));
    const added = userIds.filter(id => !before.has(id));
    if (removed.length) {
      const { error: deleteError } = await db.from('company_group_members').delete().eq('group_id', groupId).in('user_id', removed);
      if (deleteError) throw translate(deleteError);
    }
    if (added.length) {
      const { error: insertError } = await db.from('company_group_members').insert(added.map(user_id => ({ group_id: groupId, user_id })));
      if (insertError) throw translate(insertError);
    }
    await syncCourses(actor, added);
  }

  async function create(actor, { name, userIds }) {
    const members = [...new Set(userIds)];
    await checkMembers(actor, members);
    const { data, error } = await db.from('company_groups').insert({ company_id: actor.company_id, name: name.trim(), created_by: actor.id }).select('id').single();
    if (error) throw translate(error);
    await setMembers(actor, data.id, members);
    return (await list(actor)).groups.find(group => group.id === data.id);
  }

  async function update(actor, id, { name, userIds }) {
    await ownGroup(actor, id);
    const members = [...new Set(userIds)];
    await checkMembers(actor, members);
    const { error } = await db.from('company_groups').update({ name: name.trim(), updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', actor.company_id);
    if (error) throw translate(error);
    await setMembers(actor, id, members);
    return (await list(actor)).groups.find(group => group.id === id);
  }

  /** Borrar un grupo no quita los cursos ya asignados: cada persona conserva su avance. */
  async function remove(actor, id) {
    await ownGroup(actor, id);
    const { error } = await db.from('company_groups').delete().eq('id', id).eq('company_id', actor.company_id);
    if (error) throw translate(error);
    return { id };
  }

  return { list, create, update, remove };
}
