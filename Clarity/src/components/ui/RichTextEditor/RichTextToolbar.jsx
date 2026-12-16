import React, { useRef, useEffect } from "react";
import { 
  Bold, Italic, Underline, List, ListOrdered, AlignLeft, Image,
  Link, Quote, Code, Minus, Undo, Redo, Sparkles, ChevronDown, Check
} from "lucide-react";
import { FORMAT_OPTIONS } from "./editorConstants";

/**
 * RichTextToolbar — Barra de herramientas superior estilo Notion con selector limpio
 * de encabezados y botones con retroalimentación visual activa y toggle.
 */
const RichTextToolbar = ({
  currentBlockLabel,
  isDropdownOpen,
  setIsDropdownOpen,
  onSelectFormatOption,
  activeFormats,
  onToggleBold,
  onToggleItalic,
  onToggleUnderline,
  onToggleList,
  onToggleOrderedList,
  onToggleQuote,
  onToggleCodeBlock,
  onToggleIdeaClave,
  onToggleLink,
  onInsertImage,
  onInsertHorizontalRule,
  onUndo,
  onRedo,
}) => {
  const dropdownRef = useRef(null);

  // Cerrar dropdown al hacer click afuera
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [setIsDropdownOpen]);

  return (
    <div className="rich-editor-toolbar">
      {/* Selector Desplegable de Jerarquía (Párrafo / Títulos) */}
      <div className="rich-dropdown-wrapper" ref={dropdownRef}>
        <button
          type="button"
          className="rich-dropdown-btn"
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          title="Jerarquía de texto"
        >
          <span>{currentBlockLabel}</span>
          <ChevronDown size={14} className={`dropdown-chevron ${isDropdownOpen ? "open" : ""}`} />
        </button>

        {isDropdownOpen && (
          <div className="rich-dropdown-menu">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`rich-dropdown-item ${currentBlockLabel === opt.label ? "active" : ""}`}
                onClick={() => onSelectFormatOption(opt)}
              >
                <span className="dropdown-item-icon">{opt.icon}</span>
                <span className="dropdown-item-label">{opt.label}</span>
                {currentBlockLabel === opt.label && (
                  <Check size={14} className="dropdown-item-check" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rich-toolbar-divider" />

      {/* Formato en línea: Negrita, Cursiva, Subrayado */}
      <div className="rich-toolbar-group">
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.bold ? "active" : ""}`}
          onClick={onToggleBold}
          title={activeFormats.bold ? "Quitar Negrita (Ctrl+B)" : "Negrita (Ctrl+B)"}
        >
          <Bold size={15} />
        </button>
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.italic ? "active" : ""}`}
          onClick={onToggleItalic}
          title={activeFormats.italic ? "Quitar Cursiva (Ctrl+I)" : "Cursiva (Ctrl+I)"}
        >
          <Italic size={15} />
        </button>
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.underline ? "active" : ""}`}
          onClick={onToggleUnderline}
          title={activeFormats.underline ? "Quitar Subrayado (Ctrl+U)" : "Subrayado (Ctrl+U)"}
        >
          <Underline size={15} />
        </button>
      </div>

      <div className="rich-toolbar-divider" />

      {/* Listas */}
      <div className="rich-toolbar-group">
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.list ? "active" : ""}`}
          onClick={onToggleList}
          title={activeFormats.list ? "Quitar lista con viñetas" : "Lista con viñetas"}
        >
          <List size={15} />
        </button>
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.orderedList ? "active" : ""}`}
          onClick={onToggleOrderedList}
          title={activeFormats.orderedList ? "Quitar lista numerada" : "Lista numerada"}
        >
          <ListOrdered size={15} />
        </button>
      </div>

      <div className="rich-toolbar-divider" />

      {/* Bloques Especiales con Toggle y Estado Activo */}
      <div className="rich-toolbar-group">
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.quote ? "active" : ""}`}
          onClick={onToggleQuote}
          title={activeFormats.quote ? "Quitar Cita destacada" : "Cita destacada"}
        >
          <Quote size={15} />
        </button>
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.code ? "active" : ""}`}
          onClick={onToggleCodeBlock}
          title={activeFormats.code ? "Quitar Bloque de código" : "Bloque de código / Fórmula"}
        >
          <Code size={15} />
        </button>
        <button
          type="button"
          className={`rich-editor-btn highlight ${activeFormats.ideaClave ? "active" : ""}`}
          onClick={onToggleIdeaClave}
          title={activeFormats.ideaClave ? "Quitar Idea Clave" : "Insertar / Convertir en Idea Clave"}
        >
          <Sparkles size={15} />
        </button>
      </div>

      <div className="rich-toolbar-divider" />

      {/* Multimedia, Enlaces y Divisor */}
      <div className="rich-toolbar-group">
        <button
          type="button"
          className={`rich-editor-btn ${activeFormats.link ? "active" : ""}`}
          onClick={onToggleLink}
          title={activeFormats.link ? "Quitar enlace" : "Insertar enlace"}
        >
          <Link size={15} />
        </button>
        <button
          type="button"
          className="rich-editor-btn"
          onClick={onInsertImage}
          title="Insertar imagen"
        >
          <Image size={15} />
        </button>
        <button
          type="button"
          className="rich-editor-btn"
          onClick={onInsertHorizontalRule}
          title="Línea divisora"
        >
          <Minus size={15} />
        </button>
      </div>

      <div className="rich-toolbar-divider" />

      {/* Historial Deshacer / Rehacer */}
      <div className="rich-toolbar-group">
        <button
          type="button"
          className="rich-editor-btn"
          onClick={onUndo}
          title="Deshacer"
        >
          <Undo size={14} />
        </button>
        <button
          type="button"
          className="rich-editor-btn"
          onClick={onRedo}
          title="Rehacer"
        >
          <Redo size={14} />
        </button>
      </div>
    </div>
  );
};

export default RichTextToolbar;
