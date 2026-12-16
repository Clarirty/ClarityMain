import React from "react";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";

/**
 * renderBasicMarkdown / renderRichTextHtml — Renderiza el contenido WYSIWYG
 * conservando exactamente las clases de alineación de imágenes y párrafos.
 */
export const renderBasicMarkdown = (text) => {
  if (!text) return null;

  // Si el texto viene en HTML WYSIWYG desde RichTextEditor
  if (text.includes("<") && text.includes(">")) {
    // Se sanea todo el HTML (scripts, eventos, esquemas peligrosos) y se quita
    // contenteditable para bloquear interactividad en la vista de alumno/visor.
    const sanitizedHtml = sanitizeRichHtml(text);

    return (
      <div
        className="wysiwyg-rendered-content"
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    );
  }

  // Fallback para párrafos planos
  const paragraphs = text.split(/\n\n+/);
  return paragraphs.map((p, i) => (
    <p key={i} className="markdown-p" style={{ whiteSpace: 'pre-wrap' }}>{p}</p>
  ));
};
