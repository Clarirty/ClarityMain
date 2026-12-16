/**
 * Escapa `\`, `%` y `_` para usar un valor como texto literal en `.ilike()`.
 * Sin esto, un `_` (válido en un correo) coincide con cualquier carácter y un
 * `%` con cualquier texto, así que la búsqueda puede encontrar otra fila.
 */
export const escapeLike = (value) => String(value ?? '').replace(/[\\%_]/g, '\\$&');
