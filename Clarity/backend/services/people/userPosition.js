import { supabase } from '../../config/supabase.js';
import { findPosition } from '../../utils/positionKey.js';

/**
 * El cargo de una persona se guarda como `position_id` (del catálogo de su empresa); las pantallas, los correos y
 * el examen diagnóstico trabajan con su nombre. Este módulo traduce entre los dos en un solo lugar.
 */

/** Columnas para leer el cargo de una persona (asignado y elegido por ella) junto con sus nombres. */
export const USER_POSITION_COLUMNS =
  'position_id, position_status, selected_position_id, '
  + 'position:company_positions!users_position_fkey(name), selected_position:company_positions!users_selected_position_fkey(name)';

/** Para un `select` de `users`: trae el nombre del cargo asignado como la columna `cargo`. */
export const CARGO_COLUMN = '...company_positions!users_position_fkey(cargo:name)';

/** Agrega a una fila de `users` leída con USER_POSITION_COLUMNS los nombres que usa la app. */
export function withPositionNames(row) {
  if (!row) return row;
  const { position, selected_position: selected, ...rest } = row;
  return {
    ...rest,
    cargo: position?.name ?? null,
    cargo_status: row.position_status ?? 'confirmed',
    employee_selected_cargo: selected?.name ?? null,
  };
}

/** Id del cargo del catálogo de la empresa que equivale a `name` (sin importar mayúsculas ni tildes), o null. */
export async function findPositionId(companyId, name, db = supabase) {
  if (!companyId || !name) return null;
  const { data, error } = await db.from('company_positions').select('id, name').eq('company_id', companyId);
  if (error) throw error;
  return findPosition(data, name)?.id ?? null;
}
