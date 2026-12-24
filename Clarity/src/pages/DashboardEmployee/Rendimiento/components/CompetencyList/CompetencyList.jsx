import React from "react";
import { CheckCircle2, TrendingUp } from "lucide-react";
import { SectionBlock } from "@/components/layout";
import { Badge } from "@/components/ui";
import TrendDelta from "../../../components/TrendDelta/TrendDelta";
import { lowestFirst } from "../ProgressChart/series";
import "./CompetencyList.css";

const Row = ({ item, threshold, hasPrevious, style, selected, onToggle }) => {
  const hasBefore = item.previous !== null && item.previous !== undefined;
  const inGoal = item.current >= threshold;
  return (
    <li>
      <button
        type="button"
        className={`perf-competency${selected ? " is-selected" : ""}${inGoal ? " is-goal" : ""}`}
        aria-pressed={selected}
        onClick={() => onToggle(item.skill_id)}
      >
        <span className="perf-competency__name">
          <span className="perf-competency__swatch" style={selected ? { backgroundColor: style?.color, borderColor: style?.color } : undefined} aria-hidden="true" />
          <span className="perf-competency__label">{item.name}</span>
        </span>
        <span className="perf-competency__now">
          <span className="perf-competency__bar" aria-hidden="true">
            <span style={{ width: `${item.current}%` }} />
            <span className="perf-competency__goal" style={{ left: `${threshold}%` }} />
          </span>
          <strong>{item.current}%</strong>
        </span>
        <span className="perf-competency__target">{threshold}%</span>
        <span className="perf-competency__delta">
          {hasBefore
            ? <TrendDelta change={item.change} />
            : hasPrevious ? <span className="perf-competency__new">Primera vez</span> : <span className="perf-competency__new">—</span>}
        </span>
        <span className="perf-competency__status">
          {inGoal
            ? <Badge variant="success"><CheckCircle2 size={12} aria-hidden="true" /> En meta</Badge>
            : <Badge variant="warning"><TrendingUp size={12} aria-hidden="true" /> Por reforzar</Badge>}
        </span>
      </button>
    </li>
  );
};

/**
 * CompetencyList — "Competencias", como en la captura: una tabla de la más baja a la más alta con lo de ahora, la
 * meta, el cambio frente al examen anterior y el estado. Tocar una fila la suma o la quita de la gráfica de abajo;
 * el cuadrito de color es el mismo de su línea.
 *
 * @param {Array}    competencies - [{ skill_id, name, current, previous, change, trend }]
 * @param {boolean}  hasPrevious  - hay más de un examen
 * @param {number}   threshold    - meta de referencia
 * @param {Map}      styles       - skill_id → { color, dash } de la gráfica
 * @param {string[]} selected     - competencias que se ven en la gráfica
 * @param {Function} onToggle     - recibe el skill_id tocado
 */
const CompetencyList = ({ competencies, hasPrevious, threshold = 70, styles, selected, onToggle }) => {
  const ordered = lowestFirst(competencies);
  return (
    <SectionBlock title="Competencias" className="perf-competencies">
      {ordered.length ? (
        <div className="perf-competencies__table">
          <div className="perf-competencies__head" aria-hidden="true">
            <span>Competencia</span><span>Actual</span><span>Meta</span><span>Cambio</span><span>Estado</span>
          </div>
          <ul className="perf-competencies__list">
            {ordered.map(item => (
              <Row key={item.skill_id} item={item} threshold={threshold} hasPrevious={hasPrevious} style={styles.get(item.skill_id)} selected={selected.includes(item.skill_id)} onToggle={onToggle} />
            ))}
          </ul>
        </div>
      ) : <p className="perf-competencies__empty">Todavía no hay competencias evaluadas.</p>}
      <p className="perf-competencies__note">
        {hasPrevious ? "" : "Con tu próximo diagnóstico verás cuánto cambió cada una. "}
        La raya punteada es la meta de {threshold}%. Toca una competencia para verla en la gráfica de abajo.
      </p>
    </SectionBlock>
  );
};

export default CompetencyList;
