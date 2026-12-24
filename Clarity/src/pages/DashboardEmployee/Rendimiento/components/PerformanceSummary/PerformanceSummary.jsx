import React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import "./PerformanceSummary.css";

const Stat = ({ label, value, detail, long = false }) => (
  <div className="perf-summary__stat">
    <span className="perf-summary__label">{label}</span>
    <strong className={`perf-summary__value${long ? " perf-summary__value--text" : ""}`} title={long ? value : undefined}>{value}</strong>
    {detail && <span className="perf-summary__detail">{detail}</span>}
  </div>
);

const monthName = value => new Intl.DateTimeFormat("es-CO", { month: "long" }).format(new Date(value));

/** Cambio del promedio frente al examen anterior, en palabras: verde solo si subió. */
const changeDetail = (change, previousDate) => {
  if (change === null || change === undefined) return "Primer diagnóstico";
  const since = previousDate ? `desde ${monthName(previousDate)}` : "vs. el anterior";
  if (change === 0) return `Sin cambios ${since}`;
  const Icon = change > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={`perf-summary__change perf-summary__change--${change > 0 ? "up" : "down"}`}>
      <Icon size={12} aria-hidden="true" />
      {change > 0 ? "" : "−"}{Math.abs(change)} pts {since}
    </span>
  );
};

/**
 * PerformanceSummary — la fila de cifras de arriba, como en la captura: el promedio actual y cuánto cambió,
 * cuántas competencias están en la meta y la que conviene reforzar primero.
 *
 * @param {Object} kpis         - { current, worst, changeSincePrevious, exams }
 * @param {Array}  competencies - [{ current }] evaluadas en el último examen
 * @param {number} threshold    - meta de referencia (70)
 * @param {Array}  history      - [{ date }] exámenes, del más antiguo al más reciente
 */
const PerformanceSummary = ({ kpis, competencies, threshold, history = [] }) => {
  const evaluated = competencies.filter(item => item.current !== null && item.current !== undefined);
  const inGoal = evaluated.filter(item => item.current >= threshold).length;
  const change = kpis.exams > 1 ? kpis.changeSincePrevious : null;

  return (
    <section className="perf-summary" aria-label="Resumen de tu rendimiento">
      <Stat label="Resultado promedio" value={`${kpis.current ?? "—"}%`} detail={changeDetail(change, history[history.length - 2]?.date)} />
      <Stat label="En meta" value={`${inGoal} de ${evaluated.length}`} detail="competencias" />
      <Stat label="Para reforzar primero" long value={kpis.worst ? kpis.worst.name : "—"} detail={kpis.worst ? `${kpis.worst.score}%, meta ${threshold}%` : "Se verá cuando haya más de una competencia evaluada"} />
    </section>
  );
};

export default PerformanceSummary;
