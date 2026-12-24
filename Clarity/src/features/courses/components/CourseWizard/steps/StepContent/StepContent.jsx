import React, { useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { AlertCircle, ArrowDown, ArrowUp, Copy, GripVertical, MousePointerClick, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useConfirm } from "@/components/feedback";
import BlockDetailEditor from "./BlockDetailEditor";
import { PIECE_TYPES, pieceIssue, pieceMinutes, pieceType } from "./pieceInfo";
import "./StepContent.css";

// Valor por defecto estable: uno nuevo en cada render haría creer que "blocks" cambió.
const NO_BLOCKS = [];
const BLANK_DATA = {
  video: () => ({ provider: "", url: "" }),
  quiz: () => ({ questions: [{ question: "", options: ["", ""], correctIndex: 0 }] }),
  rich_text: () => ({ text: "" }),
};
const inOrder = (blocks) => blocks.map((block, order) => ({ ...block, order }));

/** Paso de contenido: a la izquierda la lista de piezas (se reordena), a la derecha el detalle de la elegida. */
const StepContent = ({ blocks = NO_BLOCKS, onChange }) => {
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragEnabledIndex, setDragEnabledIndex] = useState(null);
  const [localBlocks, setLocalBlocks] = useState(blocks);
  const [selectedId, setSelectedId] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef(null);
  const { confirm, confirmDialog } = useConfirm();

  // La copia local sigue a los bloques del padre, salvo mientras se arrastra (ahí manda el orden
  // provisional). Se resincroniza al cambiar los bloques o al terminar el arrastre, durante el
  // propio render: el patrón de React para esto, sin un efecto que escriba el estado después.
  const [lastSync, setLastSync] = useState(null);
  if (!lastSync || lastSync.blocks !== blocks || lastSync.draggedIndex !== draggedIndex) {
    setLastSync({ blocks, draggedIndex });
    if (draggedIndex === null) setLocalBlocks(blocks);
  }

  const handleAddBlock = (type) => {
    const newBlock = { id: uuidv4(), type, title: pieceType(type).defaultTitle, order: blocks.length, data: BLANK_DATA[type]() };
    onChange([...blocks, newBlock]);
    setSelectedId(newBlock.id);
  };

  const handleUpdateBlock = (id, newBlockProps) => {
    onChange(blocks.map((b) => (b.id === id ? { ...b, ...newBlockProps } : b)));
  };

  const handleRemoveBlock = async (block) => {
    const ok = await confirm({
      title: "Eliminar pieza",
      description: `Se quitará ${pieceType(block.type).article} «${block.title || "Sin título"}» con todo su contenido. El cambio queda en el curso cuando lo guardes.`,
      confirmLabel: "Eliminar pieza",
      tone: "danger",
    });
    if (!ok) return;
    const position = blocks.findIndex((b) => b.id === block.id);
    const filtered = blocks.filter((b) => b.id !== block.id);
    onChange(inOrder(filtered));
    if (selectedId === block.id) setSelectedId(filtered[Math.min(position, filtered.length - 1)]?.id ?? null);
  };

  const handleDuplicate = (block, index) => {
    const copy = { ...structuredClone(block), id: uuidv4(), title: `${block.title || "Sin título"} (copia)`.slice(0, 300) };
    onChange(inOrder([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]));
    setSelectedId(copy.id);
  };

  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(inOrder(next));
    setAnnouncement(`«${item.title || "Sin título"}» pasó a la posición ${target + 1} de ${next.length}.`);
  };

  const handleKeyDown = (event, index) => {
    if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const id = blocks[index].id;
    move(index, event.key === "ArrowUp" ? -1 : 1);
    requestAnimationFrame(() => listRef.current?.querySelector(`[data-piece="${id}"]`)?.focus());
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

  const selected = localBlocks.find((b) => b.id === selectedId) ?? localBlocks[0];
  const issues = localBlocks.map((block) => ({ block, text: pieceIssue(block) })).filter((item) => item.text);
  const totalMinutes = localBlocks.reduce((total, block) => total + pieceMinutes(block), 0);

  return (
    <div className="step-content fade-in">
      {issues.length > 0 && (
        <div className="step-content__issues" role="status">
          <strong><TriangleAlert size={14} aria-hidden="true" />Falta para publicar</strong>
          {issues.map(({ block, text }) => (
            <button key={block.id} type="button" onClick={() => setSelectedId(block.id)}>{text}: «{block.title || "Sin título"}»</button>
          ))}
        </div>
      )}

      <div className="step-content__editor">
        <aside className="pieces" aria-label="Piezas del curso">
          <div className="pieces__head">
            <strong>{localBlocks.length} {localBlocks.length === 1 ? "pieza" : "piezas"}</strong>
            <span>{totalMinutes} min</span>
          </div>
          {localBlocks.length === 0 ? (
            <div className="step-content__empty">
              <Plus size={24} aria-hidden="true" />
              <p className="step-content__empty-title">El curso no tiene piezas de contenido</p>
              <p>Agrega una lección, un video o un quiz.</p>
            </div>
          ) : (
            <>
              <p className="pieces__hint">Arrastra para reordenar, o enfoca una pieza y usa <kbd>Alt</kbd> + <kbd>↑</kbd> <kbd>↓</kbd>.</p>
              <ol className="pieces__list" ref={listRef} onDragOver={(e) => e.preventDefault()}>
                {localBlocks.map((block, index) => {
                  const { label, icon: Icon } = pieceType(block.type);
                  const minutes = pieceMinutes(block);
                  const title = block.title || "Sin título";
                  const active = selected?.id === block.id;
                  return (
                    <li
                      key={block.id || `block-${index}`}
                      className={`piece-card${active ? " is-on" : ""}${draggedIndex === index ? " piece-card--dragging" : ""}`}
                      draggable={dragEnabledIndex === index}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={handleDragOver}
                      onDragEnter={(e) => handleDragEnter(e, index)}
                      onDragEnd={handleDragEnd}
                    >
                      <span
                        className="piece-card__drag-handle"
                        title="Arrastrar para reordenar"
                        aria-hidden="true"
                        onMouseDown={() => setDragEnabledIndex(index)}
                        onMouseUp={() => setDragEnabledIndex(null)}
                      >
                        <GripVertical size={14} />
                      </span>
                      <button
                        type="button"
                        className="piece-card__main"
                        data-piece={block.id}
                        aria-current={active}
                        onClick={() => setSelectedId(block.id)}
                        onKeyDown={(e) => handleKeyDown(e, index)}
                      >
                        <Icon size={16} aria-hidden="true" />
                        <span className="piece-card__text">
                          <span className="piece-card__custom-title">{title}</span>
                          <small>{label}{minutes ? ` · ${minutes} min` : ""}</small>
                        </span>
                        {pieceIssue(block) && <span className="piece-card__flag" title="Incompleta"><AlertCircle size={14} aria-hidden="true" /><span className="course-sr-only">Incompleta</span></span>}
                      </button>
                      <span className="piece-card__actions">
                        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} title="Subir pieza" aria-label={`Subir pieza ${title}`}><ArrowUp size={14} aria-hidden="true" /></button>
                        <button type="button" disabled={index === localBlocks.length - 1} onClick={() => move(index, 1)} title="Bajar pieza" aria-label={`Bajar pieza ${title}`}><ArrowDown size={14} aria-hidden="true" /></button>
                        <button type="button" onClick={() => handleDuplicate(block, index)} title="Duplicar pieza" aria-label={`Duplicar pieza ${title}`}><Copy size={14} aria-hidden="true" /></button>
                        <button type="button" className="piece-card__delete" onClick={() => handleRemoveBlock(block)} title="Eliminar pieza" aria-label={`Eliminar pieza ${title}`}><Trash2 size={14} aria-hidden="true" /></button>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          <span className="course-sr-only" role="status">{announcement}</span>
          <div className="pieces__add" role="group" aria-label="Agregar pieza">
            {PIECE_TYPES.map(({ type, label }) => (
              <button key={type} type="button" className="btn btn--secondary btn--sm" onClick={() => handleAddBlock(type)}>
                <Plus size={14} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        </aside>

        <section className="pdetail" aria-label="Detalle de la pieza">
          {selected ? (
            <BlockDetailEditor key={selected.id} block={selected} onUpdate={handleUpdateBlock} />
          ) : (
            <div className="pdetail__empty">
              <MousePointerClick size={24} aria-hidden="true" />
              <strong>Aún no hay nada que editar</strong>
              <p>Agrega la primera pieza desde el panel de la izquierda.</p>
            </div>
          )}
        </section>
      </div>
      {confirmDialog}
    </div>
  );
};

export default StepContent;
