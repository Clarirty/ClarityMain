import { statusError } from './httpErrors.js';

const MAX_LIMIT = 500;

/**
 * Paginación opcional por `?limit=&offset=`. Sin ninguno de los dos se devuelve la lista completa, como antes, para no
 * romper a los clientes que todavía no paginan. Con alguno, se devuelve esa página y `X-Total-Count` trae el total.
 */
export function paginate(req, res, rows) {
  const { limit, offset } = req.query ?? {};
  if (limit === undefined && offset === undefined) return rows;
  const take = limit === undefined ? MAX_LIMIT : Number(limit);
  const skip = offset === undefined ? 0 : Number(offset);
  if (!Number.isInteger(take) || take < 1 || take > MAX_LIMIT) throw statusError(400, 'INVALID_PAGINATION', `El límite debe ser un entero entre 1 y ${MAX_LIMIT}.`);
  if (!Number.isInteger(skip) || skip < 0) throw statusError(400, 'INVALID_PAGINATION', 'El desplazamiento debe ser un entero de 0 o más.');
  res.set('X-Total-Count', String(rows.length));
  return rows.slice(skip, skip + take);
}
