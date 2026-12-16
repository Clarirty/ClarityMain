import React from "react";
import { Heading1, Heading2, Heading3, Type } from "lucide-react";

/**
 * Jerarquía tipográfica para el selector desplegable (Párrafo ∨).
 */
export const FORMAT_OPTIONS = [
  { id: "p", label: "Párrafo", icon: <Type size={14} />, tag: "p" },
  { id: "h1", label: "Título 1", icon: <Heading1 size={14} />, tag: "h1" },
  { id: "h2", label: "Título 2", icon: <Heading2 size={14} />, tag: "h2" },
  { id: "h3", label: "Título 3", icon: <Heading3 size={14} />, tag: "h3" },
];

/**
 * Calcula el conteo de palabras y el tiempo estimado de lectura en minutos
 * basado en una velocidad promedio estándar (WPM = 200).
 */
export function calcularTiempoLectura(textoPlano = "", wpm = 200) {
  const palabras = (textoPlano || "").trim().split(/\s+/).filter(Boolean).length;
  const minutos = Math.max(1, Math.ceil(palabras / wpm));
  return { palabras, minutos };
}

// ── Markdown utilities ────────────────────────────────────────────────────────

const MD_PATTERNS = [
  /^#{1,3}\s/m,
  /\*\*[^*]+\*\*/,
  /__[^_]+__/,
  /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/m,
  /(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/m,
  /`[^`]+`/,
  /^```/m,
  /^[-*+]\s/m,
  /^\d+\.\s/m,
  /^>\s/m,
  /^---$|^\*\*\*$/m,
  /\[.+\]\(.+\)/,
];

/**
 * Detecta si un texto pegado contiene sintaxis Markdown (≥2 patrones distintos).
 */
export function isLikelyMarkdown(text) {
  if (!text || text.length < 4) return false;
  const matches = MD_PATTERNS.filter((p) => p.test(text)).length;
  return matches >= 2;
}

export function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Esquemas de URL permitidos en enlaces Markdown; cualquier otro
// (javascript:, data:, vbscript:, etc.) se neutraliza a "#".
const SAFE_URL_SCHEME = /^(https?:|mailto:|\/|#)/i;

/**
 * Aplica transformaciones inline (bold, italic, code, links).
 * Se llama sobre texto de bloque, nunca dentro de <pre>.
 * El texto se escapa primero para que cualquier `<`/`>`/`&` tecleado o
 * pegado por el usuario no pueda inyectar HTML/atributos arbitrarios.
 */
function applyInline(text) {
  text = escapeHtml(text);
  // Bold: **text** y __text__
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/__(.+?)__/g, "<strong>$1</strong>");
  // Italic: *text* y _text_ (después de bold para no colisionar con **)
  text = text.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>");
  text = text.replace(/(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g, "<em>$1</em>");
  // Inline code: `code`
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Links: [texto](url) — se valida el esquema antes de emitir el href
  text = text.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (match, label, url) => {
      const trimmed = url.trim();
      const safeUrl = SAFE_URL_SCHEME.test(trimmed) ? trimmed : "#";
      return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
  );
  return text;
}

/**
 * Convierte texto Markdown a HTML compatible con el editor.
 * No requiere librerías externas.
 */
export function convertMarkdownToHtml(text) {
  const lines = text.split("\n");
  const result = [];
  let inCodeFence = false;
  let codeBuffer = [];
  let listItems = [];
  let listType = null;

  function flushList() {
    if (!listType || listItems.length === 0) return;
    const tag = listType;
    result.push(
      `<${tag}>${listItems.map((item) => `<li>${item}</li>`).join("")}</${tag}>`
    );
    listItems = [];
    listType = null;
  }

  for (const line of lines) {
    // ── Fenced code blocks ──────────────────────────────────────
    if (line.trim().startsWith("```")) {
      if (inCodeFence) {
        result.push(
          `<pre class="editor-code-block"><code>${codeBuffer.join("\n")}</code></pre><p><br></p>`
        );
        codeBuffer = [];
        inCodeFence = false;
      } else {
        flushList();
        inCodeFence = true;
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(escapeHtml(line));
      continue;
    }

    // ── Headings ────────────────────────────────────────────────
    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      result.push(`<h${level}>${applyInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    // ── Blockquote ──────────────────────────────────────────────
    const quoteMatch = line.match(/^>\s*(.*)/);
    if (quoteMatch) {
      flushList();
      result.push(`<blockquote>${applyInline(quoteMatch[1])}</blockquote>`);
      continue;
    }

    // ── Horizontal rule ─────────────────────────────────────────
    if (/^(---+|\*\*\*+)\s*$/.test(line.trim())) {
      flushList();
      result.push("<hr />");
      continue;
    }

    // ── Unordered list ──────────────────────────────────────────
    const ulMatch = line.match(/^[-*+]\s+(.+)/);
    if (ulMatch) {
      if (listType && listType !== "ul") flushList();
      listType = "ul";
      listItems.push(applyInline(ulMatch[1]));
      continue;
    }

    // ── Ordered list ────────────────────────────────────────────
    const olMatch = line.match(/^\d+\.\s+(.+)/);
    if (olMatch) {
      if (listType && listType !== "ol") flushList();
      listType = "ol";
      listItems.push(applyInline(olMatch[1]));
      continue;
    }

    // ── Empty line ──────────────────────────────────────────────
    if (line.trim() === "") {
      flushList();
      continue;
    }

    // ── Default: paragraph ──────────────────────────────────────
    flushList();
    result.push(`<p>${applyInline(line)}</p>`);
  }

  // Close any open code fence or list at end of input
  if (inCodeFence && codeBuffer.length > 0) {
    result.push(
      `<pre class="editor-code-block"><code>${codeBuffer.join("\n")}</code></pre>`
    );
  }
  flushList();

  return result.join("") + "<p><br></p>";
}

/**
 * Inserta HTML en la posición actual del cursor dentro del editor.
 */
export function insertHtmlAtCursor(html, editorEl) {
  editorEl.focus();
  document.execCommand("insertHTML", false, html);
}
