import React from "react";
import { ChevronLeft } from "lucide-react";
import RichTextEditor from "@/components/ui/RichTextEditor/RichTextEditor";
import QuizBlockEditor from "./QuizBlockEditor";

/** Vista de edición de una pieza de contenido: título y, según el tipo, texto enriquecido o quiz. */
const BlockDetailEditor = ({ block, hasUnsavedChanges, onBack, onUpdate }) => {
  return (
    <div className="step-content-detail fade-in">
      {/* Barra superior de navegación y estado de guardado */}
      <div className="step-content-detail__header-bar">
        <button
          type="button"
          className="detail-back-link"
          onClick={() => onBack()}
        >
          <ChevronLeft size={16} />
          <span>Volver a los bloques</span>
        </button>

        <div className="detail-save-indicator">
          <span className={`save-status-dot ${hasUnsavedChanges ? "save-status-dot--pending" : ""}`} />
          <span className="save-status-text">
            {hasUnsavedChanges ? "Cambios sin guardar" : "Todo guardado"}
          </span>
        </div>
      </div>

      {/* Tarjeta Editor Principal */}
      <div className="detail-editor-card">
        <div className="detail-editor-card__header">
          <input
            type="text"
            className="detail-editor-card__title-input"
            value={block.title || ""}
            onChange={(e) => onUpdate(block.id, { title: e.target.value })}
            placeholder="Título de la lección o tema..."
          />
        </div>

        <div className="detail-editor-card__body">
          {block.type === "rich_text" && (
            <RichTextEditor
              value={block.data?.text || ""}
              onChange={(text) => onUpdate(block.id, { data: { text } })}
              placeholder="Escribe el contenido de lectura aquí. Usa la barra superior para agregar Títulos, Idea Clave, Citas o Fórmulas..."
              minHeight={340}
            />
          )}

          {block.type === "quiz" && <QuizBlockEditor block={block} onUpdate={onUpdate} />}
        </div>
      </div>
    </div>
  );
};

export default BlockDetailEditor;
