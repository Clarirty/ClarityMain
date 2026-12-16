import sanitizeHtml from 'sanitize-html';

// Mismo conjunto que permite el editor de texto enriquecido del frontend (src/lib/sanitizeHtml.js).
const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'figcaption', 'figure',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre',
  's', 'span', 'strike', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th',
  'thead', 'tr', 'u', 'ul',
];

const COMMON_ATTRIBUTES = ['class', 'style', 'title', 'contenteditable', 'placeholder', 'data-placeholder'];

const SAFE_STYLE_VALUE = /^(?!.*(?:url\(|expression\(|javascript:|@import|var\(|\\|\/\*)).+$/i;
const ALLOWED_STYLES = Object.fromEntries(
  [
    'text-align', 'width', 'max-width', 'height', 'color', 'font-weight', 'font-style',
    'text-decoration', 'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding-left', 'text-indent', 'line-height',
  ].map((property) => [property, [SAFE_STYLE_VALUE]])
);

const INLINE_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i;

const OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    '*': COMMON_ATTRIBUTES,
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan'],
  },
  allowedStyles: { '*': ALLOWED_STYLES },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const { target, ...rest } = attribs;
      return { tagName, attribs: target === '_blank' ? { ...rest, target, rel: 'noopener noreferrer' } : rest };
    },
  },
  // Con el esquema `data:` permitido para imágenes, solo valen las de mapa de bits en base64.
  exclusiveFilter: (frame) => frame.tag === 'img' && /^data:/i.test(frame.attribs.src ?? '') && !INLINE_IMAGE.test(frame.attribs.src),
};

/** Deja pasar solo el HTML que produce el editor: sin scripts, eventos, iframes ni esquemas como `javascript:`. */
export function sanitizeRichHtml(html) {
  return typeof html === 'string' && html ? sanitizeHtml(html, OPTIONS) : '';
}

/** Sanea el texto enriquecido de los bloques de un curso; el resto de los bloques queda igual. */
export function sanitizeContentBlocks(blocks) {
  if (!Array.isArray(blocks)) return blocks;
  return blocks.map((block) =>
    block?.type === 'rich_text' && typeof block.data?.text === 'string'
      ? { ...block, data: { ...block.data, text: sanitizeRichHtml(block.data.text) } }
      : block
  );
}
