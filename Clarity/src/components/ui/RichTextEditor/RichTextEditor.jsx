import React, { useRef, useEffect, useState, useCallback } from "react";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";
import RichTextToolbar from "./RichTextToolbar";
import ImageResizeOverlay from "./ImageResizeOverlay";
import { calcularTiempoLectura, isLikelyMarkdown, convertMarkdownToHtml, insertHtmlAtCursor } from "./editorConstants";
import { useEditorInsertions } from "./useEditorInsertions";
import "./RichTextEditor.css";

const RichTextEditor = ({
  value = "",
  onChange,
  placeholder = "Escribe el contenido de lectura aquí...",
  minHeight = 360,
  label,
}) => {
  const editorRef = useRef(null);

  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    list: false,
    orderedList: false,
    quote: false,
    code: false,
    ideaClave: false,
    link: false,
  });
  const [currentBlockLabel, setCurrentBlockLabel] = useState("Párrafo");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [stats, setStats] = useState({ palabras: 0, minutos: 1 });

  // Manejo de controladores de tamaño estilo Word para imágenes
  const [selectedImg, setSelectedImg] = useState(null);
  const [imgWidth, setImgWidth] = useState(null);
  const isResizingRef = useRef(false);
  // Absorbe el click sintético que el navegador dispara justo después del
  // mouseup que termina un resize (mismo target => secuencia mousedown/mouseup/click),
  // para que no cierre el overlay de selección inmediatamente después de redimensionar.
  const justResizedRef = useRef(false);

  // Calcular estadísticas de lectura usando la fórmula estándar
  const calculateStats = useCallback(() => {
    if (!editorRef.current) return;
    const text = editorRef.current.innerText || "";
    const { palabras, minutos } = calcularTiempoLectura(text, 200);
    setStats({ palabras, minutos });
  }, []);

  // Helper para buscar ancestro en la selección
  const getSelectedAncestor = useCallback((selector) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    let node = selection.anchorNode;
    if (node && node.nodeType === 3) node = node.parentNode;
    if (node && editorRef.current && editorRef.current.contains(node)) {
      return node.closest(selector);
    }
    return null;
  }, []);

  // Actualizar estado activo de cada botón según la posición del cursor
  const updateSelectionState = useCallback(() => {
    try {
      const bold = Boolean(document.queryCommandState("bold"));
      const italic = Boolean(document.queryCommandState("italic"));
      const underline = Boolean(document.queryCommandState("underline"));
      const list = Boolean(document.queryCommandState("insertUnorderedList"));
      const orderedList = Boolean(document.queryCommandState("insertOrderedList"));

      const selection = window.getSelection();
      let quote = false;
      let code = false;
      let ideaClave = false;
      let link = false;
      let blockLabel = "Párrafo";

      if (selection && selection.rangeCount > 0) {
        let node = selection.anchorNode;
        if (node && node.nodeType === 3) node = node.parentNode;

        if (node && editorRef.current && editorRef.current.contains(node)) {
          if (node.closest(".callout-idea-clave")) ideaClave = true;
          if (node.closest("blockquote")) quote = true;
          if (node.closest("pre") || node.closest(".editor-code-block")) code = true;
          if (node.closest("a")) link = true;

          if (node.closest("h1")) blockLabel = "Título 1";
          else if (node.closest("h2")) blockLabel = "Título 2";
          else if (node.closest("h3")) blockLabel = "Título 3";
          else blockLabel = "Párrafo";
        }

        // Si el cursor ya no está sobre la imagen seleccionada (p. ej. el usuario
        // la movió con las flechas del teclado sin volver a hacer click), se
        // limpia la selección para que Backspace/Delete no la borren por error.
        if (selectedImg) {
          const range = selection.getRangeAt(0);
          const stillOnImage = typeof range.intersectsNode === "function"
            ? range.intersectsNode(selectedImg)
            : true;
          if (!stillOnImage) {
            setSelectedImg(null);
          }
        }
      }

      setActiveFormats({
        bold,
        italic,
        underline,
        list,
        orderedList,
        quote,
        code,
        ideaClave,
        link,
      });
      setCurrentBlockLabel(blockLabel);
    } catch {
      // Ignore queryCommandState errors
    }
    // Nota: el conteo de palabras/tiempo de lectura NO se recalcula aquí.
    // Este handler corre en cada onKeyUp/onMouseUp (incluida cada tecla al
    // escribir), y calculateStats() ya se invoca explícitamente en cada
    // acción que realmente cambia el contenido (handleInput, paste, inserción
    // de imagen, borrado de imagen). Duplicarlo aquí forzaba un reflow +
    // recorrido completo del texto por cada tecla presionada.
  }, [selectedImg]);

  // Inicializar contenido
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = sanitizeRichHtml(value, { editable: true });
      // El nodo de imagen seleccionado quedaría desconectado del DOM tras el resync.
      setSelectedImg(null);
      calculateStats();
    }
  }, [value, calculateStats]);

  const handleExecCommand = (command, valueArg = null) => {
    document.execCommand(command, false, valueArg);
    if (editorRef.current && onChange) {
      onChange(editorRef.current.innerHTML);
    }
    updateSelectionState();
  };

  const handleInput = () => {
    if (editorRef.current && onChange) {
      onChange(editorRef.current.innerHTML);
    }
    calculateStats();
  };

  // Detecta si el texto pegado es Markdown y lo convierte automáticamente
  const handlePaste = useCallback((e) => {
    const plain = e.clipboardData?.getData("text/plain") || "";
    if (isLikelyMarkdown(plain)) {
      e.preventDefault();
      const html = convertMarkdownToHtml(plain);
      insertHtmlAtCursor(html, editorRef.current);
      if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
      calculateStats();
      updateSelectionState();
    }
    // Si no es markdown: el browser gestiona el paste normalmente
  }, [onChange, updateSelectionState, calculateStats]);

  const handleSelectFormatOption = (opt) => {
    handleExecCommand("formatBlock", `<${opt.tag}>`);
    setIsDropdownOpen(false);
  };

  const {
    handleToggleIdeaClave,
    handleToggleQuote,
    handleToggleCodeBlock,
    handleToggleLink,
    handleInsertImage,
  } = useEditorInsertions({ editorRef, onChange, updateSelectionState, getSelectedAncestor, calculateStats });

  const handleEditorClick = (e) => {
    if (justResizedRef.current) {
      justResizedRef.current = false;
      return;
    }
    if (e.target.tagName === "IMG" && e.target.classList.contains("editor-img-item")) {
      setSelectedImg(e.target);
      setImgWidth(e.target.offsetWidth);
    } else if (!isResizingRef.current) {
      setSelectedImg(null);
    }
    updateSelectionState();
  };

  const startResize = (e, direction) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedImg) return;

    isResizingRef.current = true;
    const startX = e.clientX;
    const startWidth = selectedImg.offsetWidth;

    const onMouseMove = (moveEvent) => {
      const deltaX = moveEvent.clientX - startX;
      let newWidth = direction.includes("right") ? startWidth + deltaX : startWidth - deltaX;
      const parentWidth = editorRef.current ? editorRef.current.offsetWidth - 72 : 600;
      newWidth = Math.max(100, Math.min(newWidth, parentWidth));

      selectedImg.style.width = `${newWidth}px`;
      setImgWidth(newWidth);
    };

    const onMouseUp = () => {
      isResizingRef.current = false;
      justResizedRef.current = true;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      if (editorRef.current && onChange) {
        onChange(editorRef.current.innerHTML);
      }
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  const handleKeyDown = (e) => {
    // Eliminar imagen seleccionada con Delete / Backspace
    if (selectedImg && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      const figureParent = selectedImg.closest("figure.editor-image-figure") || selectedImg;
      figureParent.remove();
      setSelectedImg(null);
      if (editorRef.current && onChange) {
        onChange(editorRef.current.innerHTML);
      }
      calculateStats();
      return;
    }

    // Tab / Shift+Tab para indentar / desindentar ítems de lista
    if (e.key === "Tab") {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      let node = selection.anchorNode;
      if (node && node.nodeType === Node.TEXT_NODE) node = node.parentNode;
      const li = node?.closest?.("li");
      if (!li) return; // solo interceptar dentro de un ítem de lista
      e.preventDefault();
      document.execCommand(e.shiftKey ? "outdent" : "indent", false, null);
      if (editorRef.current && onChange) onChange(editorRef.current.innerHTML);
      updateSelectionState();
    }
  };

  const handleAlignImage = (alignment) => {
    if (!selectedImg) return;
    const figureParent = selectedImg.closest("figure.editor-image-figure") || selectedImg.parentElement;
    if (figureParent) {
      figureParent.classList.remove("align-left", "align-center", "align-right");
      figureParent.classList.add(`align-${alignment}`);
      if (editorRef.current && onChange) {
        onChange(editorRef.current.innerHTML);
      }
    }
  };

  const handleDeleteSelectedImg = () => {
    if (!selectedImg) return;
    const figureParent = selectedImg.closest("figure.editor-image-figure") || selectedImg;
    figureParent.remove();
    setSelectedImg(null);
    if (editorRef.current && onChange) {
      onChange(editorRef.current.innerHTML);
    }
    calculateStats();
  };

  return (
    <div className="rich-editor-wrapper" onKeyDown={handleKeyDown}>
      {label && <label className="rich-editor-label">{label}</label>}

      <div className="rich-editor-container">
        {/* Barra de herramientas superior con dropdown y toggles */}
        <RichTextToolbar
          currentBlockLabel={currentBlockLabel}
          isDropdownOpen={isDropdownOpen}
          setIsDropdownOpen={setIsDropdownOpen}
          onSelectFormatOption={handleSelectFormatOption}
          activeFormats={activeFormats}
          onToggleBold={() => handleExecCommand("bold")}
          onToggleItalic={() => handleExecCommand("italic")}
          onToggleUnderline={() => handleExecCommand("underline")}
          onToggleList={() => handleExecCommand("insertUnorderedList")}
          onToggleOrderedList={() => handleExecCommand("insertOrderedList")}
          onToggleQuote={handleToggleQuote}
          onToggleCodeBlock={handleToggleCodeBlock}
          onToggleIdeaClave={handleToggleIdeaClave}
          onToggleLink={handleToggleLink}
          onInsertImage={handleInsertImage}
          onInsertHorizontalRule={() => handleExecCommand("insertHorizontalRule")}
          onUndo={() => handleExecCommand("undo")}
          onRedo={() => handleExecCommand("redo")}
        />

        {/* Editor WYSIWYG Visual Canvas */}
        <div className="rich-editor-content-relative" onClick={handleEditorClick}>
          <div
            ref={editorRef}
            className="rich-editor-content"
            contentEditable
            onInput={handleInput}
            onPaste={handlePaste}
            onKeyUp={updateSelectionState}
            onMouseUp={updateSelectionState}
            style={{ minHeight: `${minHeight}px` }}
            data-placeholder={placeholder}
          />

          {/* Controladores de tamaño y alineación para imágenes */}
          <ImageResizeOverlay
            selectedImg={selectedImg}
            imgWidth={imgWidth}
            onStartResize={startResize}
            onAlignImage={handleAlignImage}
            onDeleteSelectedImg={handleDeleteSelectedImg}
          />
        </div>

        {/* Footer con conteo de palabras y tiempo de lectura estimado */}
        <div className="rich-editor-footer-stats">
          <span>{stats.palabras} palabras</span>
          <span className="stats-separator">•</span>
          <span>{stats.minutos} min de lectura</span>
        </div>
      </div>
    </div>
  );
};

export default RichTextEditor;
