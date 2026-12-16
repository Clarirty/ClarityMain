import { escapeHtml } from './emailLayout.js';

/**
 * Bloques de HTML que comparten los correos (tabla de datos, cita y botón), con los colores del design
 * system escritos en línea porque los clientes de correo no leen hojas de estilo. Todo lo variable se escapa.
 */

const CELL = 'padding:12px 18px;font-size:13px;line-height:20px;';
const DIVIDER = 'border-bottom:1px solid #E2E8F0;';

/** Tabla de datos: una fila `[etiqueta, valor]` por dato. La última fila no lleva línea divisoria. */
export function detailsTable(rows) {
  const html = rows.map(([label, value], index) => {
    const divider = index === rows.length - 1 ? '' : DIVIDER;
    return `<tr><td width="140" style="${CELL}width:140px;color:#64748B;${divider}">${escapeHtml(label)}</td><td style="${CELL}color:#071120;font-size:14px;font-weight:600;${divider}">${escapeHtml(value)}</td></tr>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E2E8F0;border-radius:10px;border-collapse:separate;overflow:hidden;background-color:#F4F7FF;">\n${html.join('\n')}\n</table>`;
}

/** Texto que escribió una persona, citado tal cual (respeta los saltos de línea). */
export const quoteBlock = (text) =>
  `<div style="margin:0 0 20px 0;padding:14px 18px;border-left:3px solid #1d4ed8;background-color:#F4F7FF;border-radius:0 8px 8px 0;font-size:14px;line-height:22px;color:#071120;white-space:pre-wrap;">${escapeHtml(text)}</div>`;

/** Botón con enlace; sin `url` no se muestra nada. */
export const actionButton = (url, label, { top = 8 } = {}) => (url
  ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:${top}px 0 0 0;"><tr><td align="center" style="border-radius:8px;background-color:#1d4ed8;"><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;border:1px solid #1d4ed8;border-radius:8px;background-color:#1d4ed8;color:#ffffff;font-size:14px;line-height:20px;font-weight:600;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`
  : '');

/** Separación vertical entre bloques. */
export const spacer = (height = 20) => `<div style="height:${height}px;"></div>`;
