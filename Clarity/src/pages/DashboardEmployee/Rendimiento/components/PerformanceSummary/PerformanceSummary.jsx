import React from "react";
import { Award, CheckCircle2, Target } from "lucide-react";
import TrendDelta from "../../../components/TrendDelta/TrendDelta";
import "./PerformanceSummary.css";

const STATUS = {
  excellent: { label: "Rendimiento excelente", tone: "good" },
  good: { label: "Buen rendimiento", tone: "info" },
  developing: { label: "En desarrollo", tone: "warn" },
  "needs-attention": { label: "Necesita atención", tone: "bad" },
};

const Fact = ({ icon, label, value, detail }) => (
  <div className="perf-summary__fact">
    <span className="perf-summary__fact-label"><span aria-hidden="true">{icon}</span>{label}</span>
    <strong className="perf-summary__fact-value" title={value}>{value}</strong>
    <span className="perf-summary__fact-detail">{detail}</span>
  </div>
);

/**
 * PerformanceSummary — el resumen de arriba, con el último diagnóstico real: el resultado general grande, con
 * su barra y la meta marcada, y al lado tres datos (cuántas competencias están en la meta, la más fuerte y la
 * que más conviene reforzar).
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
      <div className="perf-summary__main">
        <span className="perf-summary__label">Resultado actual</span>
        <div className="perf-summary__score">
          <strong>{kpis.current ?? "—"}%</strong>
          <span className={`perf-summary__status perf-summary__status--${status.tone}`}>{status.label}</span>
        </div>
        <div className="perf-summary__bar" role="img" aria-label={`${kpis.current ?? 0}% de 100; la meta es ${threshold}%`}>
          <span className="perf-summary__fill" style={{ width: `${current}%` }} />
          <span className="perf-summary__goal" style={{ left: `${threshold}%` }} />
        </div>
        <div className="perf-summary__foot">
          <span>Meta: {threshold}%</span>
          {kpis.exams > 1
            ? <TrendDelta change={kpis.changeSincePrevious} label="vs. examen anterior" />
            : <span>Tu punto de partida</span>}
        </div>
      </div>

      <div className="perf-summary__facts">
        <Fact
          icon={<CheckCircle2 size={15} />}
          label="En meta"
          value={`${inGoal} de ${evaluated.length}`}
          detail={`Competencias con ${threshold}% o más`}
        />
        <Fact
          icon={<Award size={15} />}
          label="Tu fortaleza"
          value={kpis.best ? kpis.best.name : "—"}
          detail={kpis.best ? `${kpis.best.score}% en el último diagnóstico` : "Sin datos todavía"}
        />
        <Fact
          icon={<Target size={15} />}
          label="Tu foco"
          value={kpis.worst ? kpis.worst.name : "—"}
          detail={kpis.worst ? `${kpis.worst.score}% · la que más conviene reforzar` : "Se verá cuando haya más de una competencia evaluada"}
        />
      </div>
    </section>
  );
};

export default PerformanceSummary;
