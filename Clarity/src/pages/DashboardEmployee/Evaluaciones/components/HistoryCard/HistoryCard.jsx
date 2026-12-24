import React from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Badge } from "@/components/ui";
import "./HistoryCard.css";

const scoreLevel = (score) => {
  if (score >= 80) return { variant: "success", label: "Excelente" };
  if (score >= 70) return { variant: "info", label: "Aprobado" };
  if (score >= 50) return { variant: "warning", label: "En desarrollo" };
  return { variant: "danger", label: "Por mejorar" };
};

/** Una fila del historial: fecha y examen a la izquierda; resultado, nivel y cambio frente al anterior a la derecha. */
const HistoryCard = ({ evaluation, previousScore }) => {
  const level = scoreLevel(evaluation.globalScore);
  const improvement = previousScore !== undefined ? evaluation.globalScore - previousScore : null;
  const Icon = improvement > 0 ? ArrowUp : improvement < 0 ? ArrowDown : Minus;

  return (
    <li className="history-row">
      <div className="history-row__text">
        <span className="history-row__date">{evaluation.date}</span>
        <span className="history-row__title">{evaluation.examTitle}</span>
      </div>
      <div className="history-row__side">
        <span className="history-row__score">{evaluation.globalScore}%</span>
        <Badge variant={level.variant}>{level.label}</Badge>
        {improvement === null
          ? <span className="history-row__delta">Primer resultado</span>
          : (
            <span className={`history-row__delta history-row__delta--${improvement > 0 ? "up" : improvement < 0 ? "down" : "same"}`}>
              <Icon size={14} aria-hidden="true" />
              {improvement > 0 ? `+${improvement}` : improvement} pts
            </span>
          )}
      </div>
    </li>
  );
};

export default HistoryCard;
