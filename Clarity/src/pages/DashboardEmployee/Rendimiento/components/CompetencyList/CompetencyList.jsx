import React, { useState } from "react";
import { Tabs } from "@/components/ui";
import TrendDelta from "../../../components/TrendDelta/TrendDelta";
import { lowestFirst } from "../ProgressChart/series";
import "./CompetencyList.css";

const EMPTY = {
  all: "Todavía no hay competencias evaluadas.",
  focus: "Ninguna: todas tus competencias están en la meta.",
  goal: "Todavía ninguna llega a la meta. Empieza por la primera de la lista.",
};

const Row = ({ item, threshold, hasPrevious, style, selected, onToggle }) => {
  const hasBefore = item.previous !== null && item.previous !== undefined;
  return (
    <li>
      <button
        type="button"
        className={`perf-competency${selected ? " is-selected" : ""}${item.current >= threshold ? " is-goal" : ""}`}
        aria-pressed={selected}
        onClick={() => onToggle(item.skill_id)}
      >
        <span className="perf-competency__name">
          <span className="perf-competency__swatch" style={selected ? { backgroundColor: style?.color, borderColor: style?.color } : undefined} aria-hidden="true" />
          <span className="perf-competency__label">{item.name}</span>
        </span>
        <span className="perf-competency__bar" aria-hidden="true">
          {hasBefore && <span className="perf-competency__before" style={{ width: `${item.previous}%` }} />}
          <span className="perf-competency__now" style={{ width: `${item.current}%` }} />
          <span className="perf-competency__goal" style={{ left: `${threshold}%` }} />
        </span>
        <span className="perf-competency__values">
          {hasBefore && <><span className="perf-competency__prev">{item.previous}%</span><span aria-hidden="true">→</span></>}
          <strong>{item.current}%</strong>
        </span>
        <span className="perf-competency__delta">
          {hasBefore
            ? <TrendDelta change={item.change} />
            : hasPrevious && <span className="perf-competency__new">Primera vez</span>}
        </span>
      </button>
    </li>
  );
};

/**
 * CompetencyList — "Tus competencias": una sola lista, de la más baja a la más alta, con un filtro
 * Todas / Para reforzar / En meta. Cada fila tiene su barra (gris: antes; azul: ahora) con la meta marcada,
 * el antes → ahora y el cambio. Tocar una fila la suma o la quita de la gráfica de abajo; el cuadrito de
 * color es el mismo de su línea.
 *
 * @param {Array}    competencies - [{ skill_id, name, current, previous, change, trend }]
 * @param {boolean}  hasPrevious  - hay más de un examen
 * @param {number}   threshold    - meta de referencia
 * @param {Map}      styles       - skill_id → { color, dash } de la gráfica
 * @param {string[]} selected     - competencias que se ven en la gráfica
 * @param {Function} onToggle     - recibe el skill_id tocado
 */
const CompetencyList = ({ competencies, hasPrevious, threshold = 70, styles, selected, onToggle }) => {
  const [filter, setFilter] = useState("all");
  const ordered = lowestFirst(competencies);
  const focus = ordered.filter(item => item.current < threshold);
  const goal = ordered.filter(item => item.current >= threshold);
  const items = { all: ordered, focus, goal }[filter];
  const tab = (id, text, count) => ({ id, label: <>{text}<span className="perf-competencies__count">{count}</span></> });
  const tabs = [tab("all", "Todas", ordered.length), tab("focus", "Para reforzar", focus.length), tab("goal", "En meta", goal.length)];

  return (
    <section className="perf-competencies" aria-labelledby="perf-competencies-title">
      <header className="perf-competencies__header">
        <div>
          <h3 id="perf-competencies-title">Tus competencias</h3>
          <p>{hasPrevious ? "De la más baja a la más alta, comparadas con la última vez que se evaluó cada una." : "De la más baja a la más alta. Con tu próximo diagnóstico verás cuánto cambió cada una."}</p>
        </div>
        <Tabs tabs={tabs} activeTab={filter} onChange={setFilter} />
      </header>

      {items.length
        ? (
          <ul className="perf-competencies__list">
            {items.map(item => (
              <Row key={item.skill_id} item={item} threshold={threshold} hasPrevious={hasPrevious} style={styles.get(item.skill_id)} selected={selected.includes(item.skill_id)} onToggle={onToggle} />
            ))}
          </ul>
        )
        : <p className="perf-competencies__empty">{EMPTY[filter]}</p>}

      <p className="perf-competencies__note">
        La raya punteada es la meta de {threshold}%. Toca una competencia para verla en la gráfica de abajo.
      </p>
    </section>
  );
};

export default CompetencyList;
