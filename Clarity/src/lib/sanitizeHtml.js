import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "a", "b", "blockquote", "br", "code", "div", "em", "figcaption", "figure",
  "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "li", "ol", "p", "pre",
  "s", "span", "strike", "strong", "sub", "sup", "table", "tbody", "td", "th",
  "thead", "tr", "u", "ul",
];

const ALLOWED_ATTR = [
  "href", "target", "rel", "src", "alt", "title", "class", "style", "width", "height",
  "colspan", "rowspan", "contenteditable", "placeholder", "data-placeholder",
];

// Atributos cuyo valor es texto, no una URL: sin esto, ALLOWED_URI_REGEXP los
// valida como si lo fueran y los descarta.
const TEXT_ATTRIBUTES = ["target", "rel", "contenteditable", "placeholder", "data-placeholder", "width", "height", "colspan", "rowspan"];

// Solo http(s), correo, teléfono, rutas propias, anclas e imágenes en base64.
const ALLOWED_URI_REGEXP = /^(?:https?:|mailto:|tel:|data:image\/(?:png|jpe?g|gif|webp|avif);base64,|\/(?!\/)|#)/i;

// Lo que el editor genera (alineación, ancho de imagen, sangría, colores). Se
// excluye lo que permite tapar la pantalla o cargar recursos (position, background, etc.).
const ALLOWED_STYLE_PROPERTIES = new Set([
  "text-align", "width", "max-width", "height", "color", "font-weight", "font-style",
  "text-decoration", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-left", "text-indent", "line-height",
]);

// Las barras invertidas (escapes CSS como "u\72l(") y los comentarios sirven para ocultar url().
const UNSAFE_STYLE_VALUE = /url\(|expression\(|javascript:|@import|var\(|\\|\/\*/i;

// Se lee el texto del atributo y no node.style: así el resultado no depende de
// qué propiedades reconozca el motor de CSS.
function filterStyle(node) {
  const kept = [];
  for (const declaration of node.getAttribute("style").split(";")) {
    const separator = declaration.indexOf(":");
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (ALLOWED_STYLE_PROPERTIES.has(property) && value && !UNSAFE_STYLE_VALUE.test(value)) {
      kept.push(`${property}: ${value}`);
    }
  }
  if (kept.length) node.setAttribute("style", `${kept.join("; ")};`);
  else node.removeAttribute("style");
}

// Al prerenderizar (scripts/prerender.mjs) no hay DOM y DOMPurify no tiene addHook.
if (DOMPurify.isSupported) DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.hasAttribute?.("style")) filterStyle(node);

  if (node.tagName === "A" && node.hasAttribute("target")) {
    if (node.getAttribute("target") === "_blank") node.setAttribute("rel", "noopener noreferrer");
    else node.removeAttribute("target");
  }
});

/**
 * Deja pasar solo el HTML que produce el editor de texto enriquecido. Todo lo
 * demás (scripts, controladores de eventos, iframes, esquemas como `javascript:`)
 * se elimina. Usar siempre antes de `dangerouslySetInnerHTML` o `innerHTML`
 * con contenido que viene de la API.
 *
 * `editable: true` conserva `contenteditable`, que el editor necesita para sus
 * cajas de idea clave y de código; en lectura se quita.
 */
export function sanitizeRichHtml(html, { editable = false } = {}) {
  if (typeof html !== "string" || !html) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP,
    ADD_URI_SAFE_ATTR: TEXT_ATTRIBUTES,
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: editable ? [] : ["contenteditable"],
  });
}
