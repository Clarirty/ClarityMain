const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa un valor para ponerlo dentro de HTML (texto o atributo entre comillas). */
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

/** Deja un valor en una sola línea: los asuntos de correo no admiten saltos de línea. */
export const singleLine = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
