import React from "react";
import TrendDelta from "../../../components/TrendDelta/TrendDelta";
import "./PerformanceSummary.css";

const STATUS = {
  excellent: { label: "Rendimiento excelente", tone: "good" },
  good: { label: "Buen rendimiento", tone: "info" },
  developing: { label: "En desarrollo", tone: "warn" },
  "needs-attention": { label: "Necesita atención", tone: "bad" },
};

const Stat = ({ label, value, detail, children, long = false }) => (
  <div className="perf-summary__stat">
    <span className="perf-summary__label">{label}</span>
    <strong className={`perf-summary__value${long ? " perf-summary__value--text" : ""}`} title={long ? value : undefined}>{value}</strong>
    {children}
    {detail && <span className="perf-summary__detail">{detail}</span>}
  </div>
);

/**
 * PerformanceSummary — la fila de cifras de arriba, como en la captura: el resultado actual (con la meta marcada en
 * una barra fina y el cambio frente al examen anterior), cuántas competencias están en la meta, la fortaleza y la que
 * conviene reforzar primero.
 *
 * @param {Object} kpis         - { current, status, best, worst, changeSincePrevious, exams }
 * @param {Array}  competencies - [{ current }] evaluadas en el último examen
 * @param {number} threshold    - meta de referencia (70)
 */
const PerformanceSummary = ({ kpis, competencies, threshold }) => {
  const status = STATUS[kpis.status] || STATUS.developing;
  const evaluated = competencies.filter(item => item.current !== null && item.current !== undefined);
  const inGoal = evaluated.filter(item => item.current >= threshold).length;
  const current = Math.max(0, Math.min(100, kpis.current ?? 0));

  return (
    <section className="perf-summary" aria-label="Resumen de tu rendimiento">
      <Stat label="Resultado actual" value={`${kpis.current ?? "—"}%`}>
        <div className="perf-summary__bar" role="img" aria-label={`${kpis.current ?? 0}% de 100; la meta es ${threshold}%`}>
          <span className="perf-summary__fill" style={{ width: `${current}%` }} />
          <span className="perf-summary__goal" style={{ left: `${threshold}%` }} />
        </div>
        <span className="perf-summary__foot">
          <span className={`perf-summary__status perf-summary__status--${status.tone}`}>{status.label}</span>
          <span>Meta: {threshold}%</span>
          {kpis.exams > 1 ? <TrendDelta change={kpis.changeSincePrevious} label="vs. examen anterior" /> : <span>Tu punto de partida</span>}
        </span>
      </Stat>
      <Stat label="En meta" value={`${inGoal} de ${evaluated.length}`} detail={`competencias con ${threshold}% o más`} />
      <Stat label="Tu fortaleza" long value={kpis.best ? kpis.best.name : "—"} detail={kpis.best ? `${kpis.best.score}% en el último diagnóstico` : "Sin datos todavía"} />
      <Stat label="Para reforzar primero" long value={kpis.worst ? kpis.worst.name : "—"} detail={kpis.worst ? `${kpis.worst.score}%, meta ${threshold}%` : "Se verá cuando haya más de una competencia evaluada"} />
    </section>
  );
};

export default PerformanceSummary;
