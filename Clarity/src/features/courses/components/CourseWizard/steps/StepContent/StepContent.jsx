import React, { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { Plus, Video, FileText, ListOrdered, Trash2, GripVertical, Edit2 } from "lucide-react";
import VideoUploader from "@/components/ui/VideoUploader/VideoUploader";
import { useConfirm } from "@/components/feedback";
import BlockDetailEditor from "./BlockDetailEditor";
import { CONTENT_BLOCK_TYPES } from "../../../../constants/courseConfig";
import "./StepContent.css";

// Valor por defecto estable: uno nuevo en cada render haría creer que "blocks" cambió.
const NO_BLOCKS = [];
const PIECE_LABEL = { video: "el video", quiz: "la mini prueba", rich_text: "el texto" };

const StepContent = ({ blocks = NO_BLOCKS, onChange, onEditingPieceChange, hasUnsavedChanges = false }) => {
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragEnabledIndex, setDragEnabledIndex] = useState(null);
  const [localBlocks, setLocalBlocks] = useState(blocks);
  const [editingBlockId, setEditingBlockId] = useState(null);
  const { confirm, confirmDialog } = useConfirm();

  React.useEffect(() => {
    if (onEditingPieceChange) {
      onEditingPieceChange(Boolean(editingBlockId));
    }
  }, [editingBlockId, onEditingPieceChange]);

  // La copia local sigue a los bloques del padre, salvo mientras se arrastra (ahí manda el orden
  // provisional). Se resincroniza al cambiar los bloques o al terminar el arrastre, durante el
  // propio render: el patrón de React para esto, sin un efecto que escriba el estado después.
  const [lastSync, setLastSync] = useState(null);
  if (!lastSync || lastSync.blocks !== blocks || lastSync.draggedIndex !== draggedIndex) {
    setLastSync({ blocks, draggedIndex });
    if (draggedIndex === null) setLocalBlocks(blocks);
  }

  const handleAddBlock = (type) => {
    const defaultTitle = 
      type === "video" ? "Video explicativo" : 
      type === "quiz" ? "Quiz de evaluación" : "Contenido de lectura";

    const newBlock = {
      id: uuidv4(),
      type,
      title: defaultTitle,
      order: blocks.length,
      data: type === "video" 
        ? { provider: "", url: "" } 
        : type === "quiz" 
        ? { questions: [{ question: "", options: ["", ""], correctIndex: 0 }] }
        : { text: "" },
    };
    const updated = [...blocks, newBlock];
    onChange(updated);
    if (type === "rich_text") {
      setEditingBlockId(newBlock.id);
    }
  };

  const handleUpdateBlock = (id, newBlockProps) => {
    const newBlocks = blocks.map((b) => (b.id === id ? { ...b, ...newBlockProps } : b));
    onChange(newBlocks);
  };

  const handleRemoveBlock = async (block) => {
    const ok = await confirm({
      title: "Eliminar pieza",
      description: `Se quitará ${PIECE_LABEL[block.type] ?? "la pieza"} «${block.title || "Sin título"}» con todo su contenido. El cambio queda en el curso cuando lo guardes.`,
      confirmLabel: "Eliminar pieza",
      tone: "danger",
    });
    if (!ok) return;
    const id = block.id;
    const filtered = blocks.filter((b) => b.id !== id);
    const reordered = filtered.map((b, index) => ({ ...b, order: index }));
    onChange(reordered);
    if (editingBlockId === id) setEditingBlockId(null);
  };

  // --- Drag & Drop ---
  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDragEnter = (e, index) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    
    const newBlocks = [...localBlocks];
    const item = newBlocks[draggedIndex];
    newBlocks.splice(draggedIndex, 1);
    newBlocks.splice(index, 0, item);
    
    setDraggedIndex(index);
    setLocalBlocks(newBlocks);
  };

  const handleDragEnd = (e) => {
    e.preventDefault();
    const finalBlocks = localBlocks.map((b, i) => ({ ...b, order: i }));
    onChange(finalBlocks);
    setDraggedIndex(null);
    setDragEnabledIndex(null);
  };

  const getBlockIcon = (type) => {
    switch (type) {
      case "video": return <Video size={18} />;
      case "quiz": return <ListOrdered size={18} />;
      default: return <FileText size={18} />;
    }
  };

  // Si se está editando un bloque activamente, mostrar la vista dedicada de edición
  const editingBlock = localBlocks.find((b) => b.id === editingBlockId);

  if (editingBlock) {
    return (
      <BlockDetailEditor
        block={editingBlock}
        hasUnsavedChanges={hasUnsavedChanges}
        onBack={() => setEditingBlockId(null)}
        onUpdate={handleUpdateBlock}
      />
    );
  }

  return (
    <div className="step-content fade-in">
      {/* Top Bar: Añadir pieza */}
      <div className="step-content__toolbar">
        <span className="step-content__toolbar-title">Añadir pieza:</span>
        <div className="step-content__toolbar-actions">
          {CONTENT_BLOCK_TYPES.map((bt) => (
            <button
              key={bt.type}
              type="button"
              className="step-piece-btn"
              onClick={() => handleAddBlock(bt.type)}
            >
              {getBlockIcon(bt.type)}
              <span>{bt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Lista de piezas */}
      <div className="step-content__blocks" onDragOver={(e) => e.preventDefault()}>
        {localBlocks.length === 0 ? (
          <div className="step-content__empty">
            <Plus className="step-content__empty-icon" size={32} />
            <h4 className="step-content__empty-title">El curso no tiene piezas de contenido</h4>
            <p className="step-content__empty-subtitle">Agrega un Texto, Video o Mini prueba desde la barra superior.</p>
          </div>
        ) : (
          localBlocks.map((block, index) => (
            <div 
              key={block.id || `block-${index}`} 
              className={`piece-card ${draggedIndex === index ? 'piece-card--dragging' : ''}`}
              draggable={dragEnabledIndex === index}
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={handleDragOver}
              onDragEnter={(e) => handleDragEnter(e, index)}
              onDragEnd={handleDragEnd}
              onClick={() => block.type !== "video" && setEditingBlockId(block.id)}
            >
              {/* Header de la Pieza */}
              <div className="piece-card__header">
                <div 
                  className="piece-card__drag-handle" 
                  title="Arrastrar para reordenar"
                  onMouseDown={() => setDragEnabledIndex(index)}
                  onMouseUp={() => setDragEnabledIndex(null)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <GripVertical size={16} />
                </div>

                <div className={`piece-card__icon-badge piece-card__icon-badge--${block.type}`}>
                  {getBlockIcon(block.type)}
                </div>

                <div className="piece-card__title-area">
                  <span className="piece-card__type-title">
                    {block.type === "video" ? "Video" : block.type === "quiz" ? "Mini prueba" : "Texto enriquecido"}
                  </span>
                  <span className="piece-card__separator">•</span>
                  <span className="piece-card__custom-title">{block.title || "Sin título"}</span>
                </div>

                <div className="piece-card__actions" onClick={(e) => e.stopPropagation()}>
                  {block.type !== "video" && (
                    <button
                      type="button"
                      className="piece-btn piece-btn--edit"
                      onClick={() => setEditingBlockId(block.id)}
                    >
                      <Edit2 size={15} />
                      <span>Editar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="piece-btn piece-btn--delete"
                    onClick={() => handleRemoveBlock(block)}
                    title="Eliminar pieza"
                    aria-label={`Eliminar pieza ${block.title || "Sin título"}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              {/* Únicamente mostrar cuerpo si es tipo video */}
              {block.type === "video" && (
                <div className="piece-card__body">
                  <VideoUploader
                    value={block.data}
                    onChange={(data) => handleUpdateBlock(block.id, { data })}
                    onRemove={() => handleUpdateBlock(block.id, { data: { url: "", provider: "", thumbnail: "" } })}
                  />
                </div>
              )}
            </div>
          ))
        )}
      </div>
      {confirmDialog}
    </div>
  );
};

export default StepContent;
