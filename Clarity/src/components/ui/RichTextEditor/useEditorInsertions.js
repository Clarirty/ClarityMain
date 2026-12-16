import { escapeHtml } from "./editorConstants";
import { useToast } from "@/components/feedback";

/**
 * Acciones de la barra que insertan o alternan bloques (idea clave, cita, código, enlace, imagen).
 * Cada una avisa el cambio con onChange y refresca el estado de los botones.
 */
export function useEditorInsertions({ editorRef, onChange, updateSelectionState, getSelectedAncestor, calculateStats }) {
  const toast = useToast();

  // Toggle de Idea Clave: Si está activo lo quita y vuelve a párrafo; si no, lo inserta
  const handleToggleIdeaClave = () => {
    const existingCallout = getSelectedAncestor(".callout-idea-clave");
    if (existingCallout) {
      const textElem = existingCallout.querySelector(".callout-idea-clave__text") || existingCallout;
      const textContent = textElem.innerHTML || "";
      const p = document.createElement("p");
      p.innerHTML = textContent.trim() ? textContent : "<br>";
      existingCallout.parentNode.replaceChild(p, existingCallout);
    } else {
      const selection = window.getSelection();
      const selectedText = selection && selection.toString().trim();
      const innerHtml = selectedText ? escapeHtml(selectedText) : "<br>";
      const ideaHtml = `
        <div class="callout-idea-clave" contenteditable="true">
          <div class="callout-idea-clave__tag" contenteditable="false">IDEA CLAVE</div>
          <p class="callout-idea-clave__text" data-placeholder="Escribe la idea clave o punto destacado aquí...">${innerHtml}</p>
        </div>
        <p><br></p>
      `;
      document.execCommand("insertHTML", false, ideaHtml);
    }
    if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
    updateSelectionState();
  };

  // Toggle de Cita: Si está en una cita la quita a párrafo; si no, aplica blockquote
  const handleToggleQuote = () => {
    const existingQuote = getSelectedAncestor("blockquote");
    if (existingQuote) {
      document.execCommand("formatBlock", false, "<p>");
    } else {
      document.execCommand("formatBlock", false, "<blockquote>");
    }
    if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
    updateSelectionState();
  };

  // Toggle de Bloque de Código: Si está en código lo convierte a párrafo; si no, crea el bloque pre
  const handleToggleCodeBlock = () => {
    const existingCode = getSelectedAncestor("pre, .editor-code-block");
    if (existingCode) {
      const text = existingCode.innerText || existingCode.textContent || "";
      const p = document.createElement("p");
      if (text.trim()) {
        // textContent evita reinterpretar entidades decodificadas (p.ej. "&lt;script&gt;")
        // como HTML vivo al pasar de <code> a párrafo.
        p.textContent = text;
      } else {
        p.innerHTML = "<br>";
      }
      existingCode.parentNode.replaceChild(p, existingCode);
    } else {
      const selection = window.getSelection();
      const selectedText = selection && selection.toString().trim();
      const innerHtml = selectedText ? `<code>${escapeHtml(selectedText)}</code>` : `<code data-placeholder="Escribe el código o fórmula aquí..."><br></code>`;
      const codeHtml = `
        <pre class="editor-code-block" contenteditable="true" data-placeholder="Escribe el código o fórmula aquí...">${innerHtml}</pre>
        <p><br></p>
      `;
      document.execCommand("insertHTML", false, codeHtml);
    }
    if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
    updateSelectionState();
  };

  // Toggle de Enlace: Si está en un enlace lo quita; si no, solicita la URL
  const handleToggleLink = () => {
    const existingLink = getSelectedAncestor("a");
    if (existingLink) {
      document.execCommand("unlink", false, null);
    } else {
      const url = prompt("Introduce la URL del enlace:");
      if (url) {
        document.execCommand("createLink", false, url);
      }
    }
    if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
    updateSelectionState();
  };

  const handleInsertImage = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";

    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error("La imagen no debe superar los 5 MB.");
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          const imgHtml = `
            <figure class="editor-image-figure align-center" contenteditable="false">
              <img src="${reader.result}" alt="Imagen insertada" class="editor-img-item" />
              <figcaption class="editor-img-caption" contenteditable="true" placeholder="Añade un pie de foto..."></figcaption>
            </figure>
            <p><br></p>
          `;
          document.execCommand("insertHTML", false, imgHtml);
          if (editorRef.current && onChange) {
            onChange(editorRef.current.innerHTML);
          }
          calculateStats();
        };
        reader.readAsDataURL(file);
      }
    };

    input.click();
  };

  return { handleToggleIdeaClave, handleToggleQuote, handleToggleCodeBlock, handleToggleLink, handleInsertImage };
}
