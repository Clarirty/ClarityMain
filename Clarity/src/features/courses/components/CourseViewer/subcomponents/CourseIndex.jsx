import React from "react";
import { PlayCircle, FileText, ListOrdered, CheckCircle2, LockKeyhole } from "lucide-react";
import { Card } from "@/components/ui";

/**
 * CourseIndex — Sidebar que muestra el listado de módulos y el progreso.
 *
 * @param {Array} blocks          - Lista de bloques de contenido del curso
 * @param {string} activeBlockId  - ID del bloque actualmente seleccionado
 * @param {Function} onSelectBlock- Callback para seleccionar un bloque
 * @param {Array} competencies    - Lista de competencias del curso
 */
const CourseIndex = ({ blocks, activeBlockId, onSelectBlock, competencies, completedBlockIds = new Set(), unlockedIndex = blocks.length - 1, isSavingProgress = false }) => {
  const getBlockIcon = (type) => {
    switch (type) {
      case 'video': return <PlayCircle size={16} />;
      case 'quiz': return <ListOrdered size={16} />;
      default: return <FileText size={16} />;
    }
  };

  const getBlockLabel = (type) => {
    switch (type) {
      case 'video': return 'Video de la lección';
      case 'quiz': return 'Mini prueba';
      default: return 'Lectura de apoyo';
    }
  };

  return (
    <aside className="course-viewer-view__sidebar">
      <Card className="course-index">
        <header className="course-index__header">
          <h3>Contenido del curso</h3>
          <div className="course-index__progress-bar">
            <div 
              className="course-index__progress-fill" 
              style={{ width: `${blocks.length ? (blocks.filter((item, index) => completedBlockIds.has(String(item.id ?? index))).length / blocks.length) * 100 : 0}%` }}
            />
          </div>
        </header>
        <div className="course-index__list">
          {blocks.map((block, idx) => {
            const locked = idx > unlockedIndex;
            return (
            <button
              key={block.id ?? idx}
              type="button"
              className={`course-index__item ${activeBlockId === block.id ? 'course-index__item--active' : ''}${locked ? ' course-index__item--locked' : ''}`}
              onClick={() => onSelectBlock(idx)}
              disabled={locked || isSavingProgress}
              aria-label={locked ? `Módulo ${idx + 1} bloqueado. Completa el anterior para continuar.` : undefined}
            >
              <div className="item-icon">
                {getBlockIcon(block.type)}
              </div>
              <div className="item-info">
                <span className="item-label">Módulo {idx + 1}</span>
                <span className="item-name">
                  {block.title || getBlockLabel(block.type)}
                </span>
              </div>
              {locked ? <LockKeyhole className="item-locked" size={16} aria-hidden="true" /> : completedBlockIds.has(String(block.id ?? idx)) ? <CheckCircle2 className="item-completed" size={17} /> : activeBlockId === block.id && <div className="item-indicator" />}
            </button>
          ); })}
        </div>
      </Card>

      {competencies?.length > 0 && (
        <Card className="course-viewer-competencies">
          <h4>Lo que aprenderás</h4>
          <div className="competencies-grid">
            {competencies.map(c => (
              <span key={c} className="comp-tag">{c}</span>
            ))}
          </div>
        </Card>
      )}
    </aside>
  );
};

export default CourseIndex;
