/**
 * Cargo canónico. Un mismo cargo llega escrito de muchas formas ("Contador", "contador ", "CONTADOR",
 * "Analísta de datos"): sin una forma única, el examen de un cargo no se encuentra y dos personas con el
 * mismo cargo parecen tener cargos distintos.
 *
 * - `cleanPositionName`: lo que se guarda y se muestra (espacios colapsados, sin extremos).
 * - `normalizePositionKey`: lo que se COMPARA (además sin tildes ni mayúsculas). No se muestra ni se guarda
 *   como nombre; solo sirve para decidir si dos textos son el mismo cargo.
 *
 * Límite conocido: quitar tildes también iguala "ñ" con "n" ("Diseñador" = "Disenador"). Para nombres de
 * cargo es lo deseable (la gente omite la tilde); no se usa para nada que no sean cargos.
 */
export const MAX_POSITION_NAME_LENGTH = 120;

// Espacios "invisibles" (de ancho cero) que llegan al copiar y pegar desde Excel o la web.
const INVISIBLE = new RegExp(`[${[0x200b, 0x200c, 0x200d, 0x2060, 0xfeff].map((code) => String.fromCharCode(code)).join('')}]`, 'g');

export function cleanPositionName(name) {
  return String(name ?? '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

export function normalizePositionKey(name) {
  return cleanPositionName(name)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** ¿Es el mismo cargo? Un texto vacío nunca coincide con nada (ni con otro vacío). */
export function samePosition(a, b) {
  const key = normalizePositionKey(a);
  return key !== '' && key === normalizePositionKey(b);
}

/** El cargo del catálogo (`{ name }`) que equivale a `name`, o null si no está. */
export function findPosition(positions, name) {
  const key = normalizePositionKey(name);
  if (!key) return null;
  return (positions ?? []).find((position) => normalizePositionKey(position.name) === key) ?? null;
}
