import React from "react";
import "./SummaryCard.css";

/**
 * SummaryCard — tarjeta de resumen: un dato clave con su icono, una línea de apoyo y, si hace falta, una acción
 * (interruptor, botón). Para una tira de 2–4 datos al inicio de una pantalla; para métricas de un dashboard con
 * tendencia usa `StatCard`.
 *
 * @param {React.ReactNode} icon
 * @param {string} label - nombre del dato, corto
 * @param {React.ReactNode} value - el dato
 * @param {React.ReactNode} [description] - una línea de apoyo bajo el dato
 * @param {React.ReactNode} [action] - control a la derecha (por ejemplo un Switch)
 * @param {"accent"|"success"|"warning"|"danger"|"neutral"} [tone="accent"] - color del icono
 */
const SummaryCard = ({ icon, label, value, description, action, tone = "accent", className = "" }) => (
  <div className={["summary-card", className].filter(Boolean).join(" ")}>
    <span className={`summary-card__icon summary-card__icon--${tone}`} aria-hidden="true">{icon}</span>
    <div className="summary-card__body">
      <span className="summary-card__label">{label}</span>
      <span className="summary-card__value">{value}</span>
      {description && <span className="summary-card__description">{description}</span>}
    </div>
    {action && <div className="summary-card__action">{action}</div>}
  </div>
);

export default SummaryCard;
