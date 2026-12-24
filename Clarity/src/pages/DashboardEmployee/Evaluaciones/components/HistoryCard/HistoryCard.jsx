import React from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Badge } from "@/components/ui";
import "./HistoryCard.css";

/** Una fila del historial: fecha y examen a la izquierda; resultado y cambio frente al anterior a la derecha. */
const HistoryCard = ({ evaluation, previousScore }) => {
  const improvement = previousScore !== undefined ? evaluation.globalScore - previousScore : null;
  const Icon = improvement > 0 ? ArrowUp : improvement < 0 ? ArrowDown : Minus;

  return (
    <li className="history-row">
      <div className="history-row__text">
        <span className="history-row__date">{evaluation.date}</span>
        <span className="history-row__title">{evaluation.examTitle}</span>
      </div>
      <div className="history-row__side">
        <Badge variant="info" dot={false}>{evaluation.globalScore} %</Badge>
        {improvement === null
          ? <span className="history-row__delta">Primer resultado</span>
          : (
            <span className={`history-row__delta history-row__delta--${improvement > 0 ? "up" : improvement < 0 ? "down" : "same"}`}>
              <Icon size={14} aria-hidden="true" />
              {Math.abs(improvement)} pts
              <span className="history-row__sr">{improvement > 0 ? " más que el anterior" : improvement < 0 ? " menos que el anterior" : " de cambio"}</span>
            </span>
          )}
      </div>
    </li>
  );
};

export default HistoryCard;
