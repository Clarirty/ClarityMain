import React from "react";
import RichTextEditor from "@/components/ui/RichTextEditor/RichTextEditor";
import VideoUploader from "@/components/ui/VideoUploader/VideoUploader";
import QuizBlockEditor from "./QuizBlockEditor";
import { pieceType } from "./pieceInfo";

/** Detalle de la pieza elegida: título y, según el tipo, texto enriquecido, video o quiz. */
const BlockDetailEditor = ({ block, onUpdate }) => {
  const { label, icon: Icon } = pieceType(block.type);
  return (
    <>
      <span className="pdetail__type"><Icon size={14} aria-hidden="true" />{label}</span>
      <label className="pdetail__field">
        <span>Título de la pieza</span>
        <input
          type="text"
          className="pdetail__input detail-editor-card__title-input"
          value={block.title || ""}
          onChange={(e) => onUpdate(block.id, { title: e.target.value })}
          placeholder="Ej.: Cómo abrir la llamada"
        />
      </label>

      {block.type === "rich_text" && (
        <RichTextEditor
          value={block.data?.text || ""}
          onChange={(text) => onUpdate(block.id, { data: { text } })}
          placeholder="Escribe el contenido de lectura aquí. Usa la barra superior para agregar títulos, ideas clave, citas o fórmulas."
          minHeight={320}
        />
      )}
      {block.type === "video" && (
        <VideoUploader
          value={block.data}
          onChange={(data) => onUpdate(block.id, { data })}
          onRemove={() => onUpdate(block.id, { data: { url: "", provider: "", thumbnail: "" } })}
        />
      )}
      {block.type === "quiz" && <QuizBlockEditor block={block} onUpdate={onUpdate} />}
    </>
  );
};

export default BlockDetailEditor;
