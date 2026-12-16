import React from "react";
import { Clock, HelpCircle, RefreshCw, CalendarClock, CheckCircle2, Play } from "lucide-react";
import "./ExamCard.css";

const STATUS_CONFIG = {
  available: {
    label: "Disponible",
    className: "exam-status--available",
    icon: <Play size={13} />,
  },
  scheduled: {
    label: "Programado",
    className: "exam-status--scheduled",
    icon: <CalendarClock size={13} />,
  },
  "in-progress": {
    label: "En curso",
    className: "exam-status--in-progress",
    icon: <Play size={13} />,
  },
};

const TYPE_CONFIG = {
  diagnostic: { label: "Diagnóstico Inicial", className: "exam-type--diagnostic" },
  "follow-up": { label: "Seguimiento", className: "exam-type--followup" },
};

/**
 * ExamCard — Tarjeta de un examen disponible o programado.
 * Muestra la descripción del examen, las competencias que evalúa, su duración estimada,
 * la frecuencia de evaluación y la próxima fecha programada.
 *
 * @param {Object} exam - Objeto con la información del examen (título, descripción, competencias, meta)
 * @param {Function} [onStart] - Se llama al pulsar "Iniciar Evaluación"
 */
const ExamCard = ({ exam, onStart }) => {
  const statusCfg = STATUS_CONFIG[exam.status];
  const typeCfg = TYPE_CONFIG[exam.type];
  const isAvailable = exam.status === "available";

  return (
    <div className={`exam-card ${isAvailable ? "exam-card--available" : "exam-card--scheduled"}`}>
      {/* Top bar */}
      <div className="exam-card__topbar">
        <span className={`exam-type-badge ${typeCfg.className}`}>{typeCfg.label}</span>
        <span className={`exam-status-badge ${statusCfg.className}`}>
          {statusCfg.icon}
          {statusCfg.label}
        </span>
      </div>

      {/* Main content */}
      <div className="exam-card__body">
        <h3 className="exam-card__title">{exam.title}</h3>
        <p className="exam-card__description">{exam.description}</p>
      </div>

      {/* Competencies */}
      {exam.competencies.length > 0 && (
      <div className="exam-card__competencies">
        <span className="competencies-label">Competencias evaluadas:</span>
        <div className="competencies-list">
          {exam.competencies.map((comp) => (
            <span key={comp} className="competency-tag">
              <CheckCircle2 size={11} />
              {comp}
            </span>
          ))}
        </div>
      </div>
      )}

      {/* Meta info */}
      <div className="exam-card__meta">
        <div className="exam-meta-item">
          <Clock size={14} />
          <span>{exam.durationMinutes} min aprox.</span>
        </div>
        <div className="exam-meta-item">
          <HelpCircle size={14} />
          <span>{exam.totalQuestions} preguntas</span>
        </div>
        {exam.frequency && (
          <div className="exam-meta-item">
            <RefreshCw size={14} />
            <span>Frecuencia: {exam.frequency}</span>
          </div>
        )}
        {exam.dueText && (
          <div className="exam-meta-item exam-meta-item--date">
            <CalendarClock size={14} />
            <span>{exam.dueText}</span>
          </div>
        )}
        {exam.nextScheduledDate && (
          <div className="exam-meta-item exam-meta-item--date">
            <CalendarClock size={14} />
            <span>Próxima: {exam.nextScheduledDate}</span>
          </div>
        )}
      </div>

      {/* CTA */}
      <button
        className={`exam-card__cta ${isAvailable ? "cta--primary" : "cta--disabled"}`}
        disabled={!isAvailable}
        onClick={isAvailable ? onStart : undefined}
      >
        {isAvailable ? "Iniciar Evaluación" : `Disponible el ${exam.nextScheduledDate}`}
      </button>
    </div>
  );
};

export default ExamCard;
