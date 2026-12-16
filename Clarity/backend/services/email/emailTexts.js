import { escapeHtml, singleLine } from '../../utils/escapeHtml.js';

/**
 * Textos editables de un correo: asunto, título, mensaje principal y (si el correo lo tiene) mensaje
 * final. Se escriben con `{{datos}}` que se sustituyen al enviar y `**negrita**`. Nunca llevan HTML:
 * los datos y el texto se escapan, así que lo que se edite no puede meter etiquetas ni enlaces.
 */
const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;

/** Los `{{datos}}` que usa un texto. */
export const placeholdersIn = (text) => [...String(text ?? '').matchAll(PLACEHOLDER)].map((match) => match[1]);

/** Texto plano con los datos sustituidos (y sin espacios antes de una coma si el dato venía vacío). */
export const fillText = (template, values) =>
  String(template ?? '')
    .replace(PLACEHOLDER, (_match, key) => String(values[key] ?? ''))
    .replace(/ +,/g, ',');

/** Asunto: una sola línea, sin saltos que permitan inyectar cabeceras. */
export const subjectText = (template, values) => singleLine(fillText(template, values));

/** HTML de una línea: datos escapados y `**negrita**` permitida (solo si los asteriscos están emparejados). */
export function inlineHtml(template, values) {
  const parts = String(template ?? '').split('**');
  const paired = parts.length % 2 === 1;
  return parts
    .map((part, index) => {
      const html = escapeHtml(fillText(part, values));
      return paired && index % 2 === 1 ? `<strong>${html}</strong>` : html;
    })
    .join('');
}

/**
 * Párrafos de un texto (separados por una línea en blanco). `lastBottom` es el margen de abajo del
 * último párrafo; los demás llevan 20 px.
 */
export function paragraphsHtml(template, values, { lastBottom = 20, top = 0 } = {}) {
  const blocks = String(template ?? '').trim().split(/\n{2,}/).filter(Boolean);
  return blocks
    .map((block, index) => {
      const bottom = index === blocks.length - 1 ? lastBottom : 20;
      const margin = `${index === 0 ? top : 0}px 0 ${bottom}px 0`;
      return `<p style="margin:${margin};font-size:15px;line-height:24px;">${block.split('\n').map((line) => inlineHtml(line, values)).join('<br/>')}</p>`;
    })
    .join('\n');
}

/** Los textos de un correo: los editados donde los hay y los originales en el resto. */
export const resolveTexts = (defaults, override) =>
  Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, override?.[key] ?? value]));
