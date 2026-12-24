import React from "react";
import { ArrowDown, ArrowUp, CircleCheck, TrendingUp } from "lucide-react";
import { SectionBlock } from "@/components/layout";
import { Badge } from "@/components/ui";
import LevelMeter from "@/components/ui/LevelMeter/LevelMeter";
import { lowestFirst } from "../ProgressChart/series";
import "./CompetencyList.css";

const Change = ({ item, hasPrevious }) => {
  if (item.previous === null || item.previous === undefined) return <span className="perf-competency__new">{hasPrevious ? "Primera vez" : "—"}</span>;
  if (!item.change) return <span className="perf-competency__new">Sin cambio</span>;
  const Icon = item.change > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={`perf-competency__change perf-competency__change--${item.change > 0 ? "up" : "down"}`}>
      <Icon size={12} aria-hidden="true" />{item.change > 0 ? "+" : "−"}{Math.abs(item.change)} pts
    </span>
  );
};

const Row = ({ item, threshold, hasPrevious, style, selected, onToggle }) => {
  const inGoal = item.current >= threshold;
  // Sin un segundo diagnóstico no hay gráfica: la fila es solo lectura.
  const Tag = hasPrevious ? "button" : "div";
  const marked = hasPrevious && selected;
  return (
    <li>
      <Tag
        className={`perf-competency${marked ? " is-selected" : ""}${hasPrevious ? "" : " perf-competency--first"}`}
        style={marked && style ? { "--series": style.color } : undefined}
        {...(hasPrevious ? { type: "button", "aria-pressed": selected, onClick: () => onToggle(item.skill_id) } : {})}
      >
        <span className="perf-competency__label">{item.name}</span>
        <span className="perf-competency__now" data-label="Actual"><LevelMeter score={item.current} threshold={threshold} /></span>
        <span className="perf-competency__target" data-label="Meta">{threshold}%</span>
        {hasPrevious && <span className="perf-competency__delta" data-label="Cambio"><Change item={item} hasPrevious={hasPrevious} /></span>}
        <span className="perf-competency__status" data-label="Estado">
          {inGoal
            ? <Badge variant="success" dot={false}><CircleCheck size={12} aria-hidden="true" />En meta</Badge>
            : <Badge variant="warning" dot={false}><TrendingUp size={12} aria-hidden="true" />Por reforzar</Badge>}
        </span>
      </Tag>
    </li>
  );
};

/**
 * CompetencyList — "Competencias", como en la captura: una tabla de la más baja a la más alta con lo de ahora, la
 * meta, el cambio frente al examen anterior y el estado. Tocar una fila la suma o la quita de la gráfica de abajo;
 * la marca de color a la izquierda es la de su línea.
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
          <div className={`perf-competencies__head${hasPrevious ? "" : " perf-competencies__head--first"}`} aria-hidden="true">
            <span>Competencia</span><span>Actual</span><span>Meta</span>{hasPrevious && <span>Cambio</span>}<span>Estado</span>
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
        La meta es {threshold}%.{hasPrevious ? " Toca una competencia para verla en la gráfica de abajo." : ""}
      </p>
    </SectionBlock>
  );
};

export default CompetencyList;
