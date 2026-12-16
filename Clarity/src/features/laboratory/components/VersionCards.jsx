import React from "react";
import { Download, Trash2 } from "lucide-react";
import { formatExamDate, resultTone } from "./examFormat";
import "./ExamPages.css";

/**
 * Una carta por versión del examen, la vigente primero. Las respondidas
 * muestran el puntaje; todas se pueden abrir, descargar y eliminar por separado.
 */
export const VersionCards = ({ versions, onOpen, onEditCurrent, onDownloadReport, onRequestDeleteVersion, readOnly = false }) => (
  <div className="ver-grid">
    {versions.map((version, index) => {
      const isCurrent = index === 0;
      const answered = Boolean(version.completedAt);
      return (
        <article key={version.id} className={`ver-card${isCurrent ? " ver-card--current" : ""}`}>
          <div className="ver-card__main">
            <div className="ver-card__head">
              <strong>Versión {version.version}</strong>
              <span className={`ver-pill${isCurrent ? " ver-pill--green" : ""}`}>{isCurrent ? "Vigente" : "Anterior"}</span>
            </div>
            <p className="exam-pg__muted">Creada el {formatExamDate(version.createdAt)}</p>
            {answered ? (
              <div className="ver-card__score">
                <p><strong>{version.correct} de {version.total}</strong> · {version.percentage} %</p>
                <div className={`exam-pg__bar exam-pg__bar--${resultTone(version.percentage)}`}><i style={{ width: `${version.percentage}%` }} /></div>
              </div>
            ) : (
              <p className="ver-card__score"><strong>Sin responder</strong></p>
            )}
          </div>
          <div className="ver-card__actions" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${Number(Boolean(onDownloadReport)) + Number(Boolean(onRequestDeleteVersion))}, 42px)` }}>
            <button type="button" className="exam-pg__btn" onClick={() => onOpen(version)}>{answered ? "Ver respuestas" : "Ver preguntas"}</button>
            {!readOnly && isCurrent && !answered && <button type="button" className="exam-pg__btn" onClick={onEditCurrent}>Editar</button>}
            {onDownloadReport && <button type="button" className="exam-pg__btn exam-pg__btn--icon" onClick={() => onDownloadReport(version.id)} title={`Descargar informe PDF de la versión ${version.version}`} aria-label={`Descargar informe PDF de la versión ${version.version}`}>
              <Download size={16} aria-hidden="true" />
            </button>}
            {onRequestDeleteVersion && <button type="button" className="exam-pg__btn exam-pg__btn--icon ver-card__delete" onClick={() => onRequestDeleteVersion(version)} title={`Eliminar versión ${version.version}`} aria-label={`Eliminar versión ${version.version}`}><Trash2 size={16} aria-hidden="true" /></button>}
          </div>
        </article>
      );
    })}
  </div>
);
