import React from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import "./HistoryCard.css";

/**
 * Retorna color y etiqueta según la calificación global.
 */
const getScoreStyle = (score) => {
  if (score >= 80) return { color: "var(--success-fg)", label: "Excelente" };
  if (score >= 70) return { color: "var(--blue-600)", label: "Aprobado" };
  if (score >= 50) return { color: "var(--amber-500)", label: "En desarrollo" };
  return { color: "var(--danger-fg)", label: "Por mejorar" };
};

/**
 * HistoryCard — Tarjeta de una evaluación completada (Historial).
 * Muestra el título del examen, la fecha de presentación, la calificación global 
 * en un anillo de progreso (score ring) y el delta (mejora/empeoramiento) respecto a la evaluación anterior.
 *
 * @param {Object} evaluation - Objeto con datos de la evaluación completada
 * @param {number} [previousScore] - Calificación de la evaluación anterior para calcular el delta
 */
const HistoryCard = ({ evaluation, previousScore }) => {
  const scoreStyle = getScoreStyle(evaluation.globalScore);
  const improvement =
    previousScore !== undefined ? evaluation.globalScore - previousScore : null;

  return (
    <div className="history-card">
      <div className="history-card__header">
        <div className="history-header__left">
          {/* Score Ring */}
          <div className="history-score-ring">
            <svg viewBox="0 0 36 36" className="score-ring__svg">
              <path
                className="score-ring__bg"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className="score-ring__fill"
                strokeDasharray={`${evaluation.globalScore}, 100`}
                style={{ stroke: scoreStyle.color }}
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="score-ring__value">{evaluation.globalScore}</span>
          </div>

          <div className="history-header__info">
            <span className="history-exam-title">{evaluation.examTitle}</span>
            <span className="history-date">{evaluation.date}</span>
          </div>
        </div>

        <div className="history-header__right">
          {improvement !== null && (
            <span
              className="improvement-badge"
              style={{
                color: improvement >= 0 ? "var(--success-fg)" : "var(--danger-fg)",
                backgroundColor: improvement >= 0 ? "var(--green-100)" : "var(--red-100)",
              }}
            >
              {improvement > 0 ? (
                <TrendingUp size={13} />
              ) : improvement < 0 ? (
                <TrendingDown size={13} />
              ) : (
                <Minus size={13} />
              )}
              {improvement > 0 ? `+${improvement}` : improvement} pts
            </span>
          )}
          <span className="score-label" style={{ color: scoreStyle.color }}>
            {scoreStyle.label}
          </span>
        </div>
      </div>
    </div>
  );
};

export default HistoryCard;
