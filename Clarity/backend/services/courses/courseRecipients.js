import { statusError } from '../../utils/httpErrors.js';

export const RECIPIENTS_MESSAGE = 'Una persona o un grupo elegido ya no está disponible. Revisa con quién compartes el curso.';

/**
 * Personas activas y grupos de la empresa a quienes se comparte un curso no listado. Se comprueba ANTES de
 * guardar el curso (si no, un destinatario inválido respondía 400 pero el curso ya quedaba guardado).
 * Va en lotes de 100 para no armar una URL gigante con mil ids.
 */
export async function assertRecipientsAvailable(db, companyId, userIds = [], groupIds = []) {
  const check = async (table, ids, extra) => {
    const unique = [...new Set(ids)];
    for (let index = 0; index < unique.length; index += 100) {
      const batch = unique.slice(index, index + 100);
      let query = db.from(table).select('id').in('id', batch).eq('company_id', companyId);
      if (extra) query = query.eq(extra[0], extra[1]);
      const { data, error } = await query;
      if (error) throw error;
      if ((data || []).length !== batch.length) throw statusError(400, 'RECIPIENTS_INVALID', RECIPIENTS_MESSAGE);
    }
  };
  await check('users', userIds, ['status', 'active']);
  await check('company_groups', groupIds);
}
