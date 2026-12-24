import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { LineChart as LineIcon } from "lucide-react";
import { SectionBlock } from "@/components/layout";
import { Button, EmptyState } from "@/components/ui";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import "./ProgressChart.css";

// La meta en gris oscuro: el naranja queda para la racha.
const GOAL = "var(--text-secondary)";

const dateLabel = value => new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" }).format(new Date(value)).replace(/ de /g, " ").replace(".", "");
const AVERAGE = { key: "__average", label: "Promedio", color: "var(--chart-1)" };

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="tooltip-label">{label}</p>
      {payload.map(entry => (
        <p key={entry.dataKey} className="tooltip-value" style={{ color: entry.color }}>
          {entry.name}: <strong>{entry.value ?? "—"}%</strong>
        </p>
      ))}
    </div>
  );
};

/** Muestra de la línea (color y trazo) para la leyenda. */
const LegendLine = ({ color, dash }) => (
  <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
    <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash} strokeLinecap="round" />
  </svg>
);

/**
 * ProgressChart — "Tu progreso entre diagnósticos": el promedio y una línea por cada competencia marcada en la
 * lista de arriba, con la meta como referencia. Con un solo examen no hay línea que dibujar todavía. No tiene botones propios: lo que se ve lo
 * decide la lista (al entrar, las competencias más bajas). La línea general está en el panel principal.
 *
 * @param {Array}    history      - [{ id, version, date, overall, skills: { skillId: % } }]
 * @param {Array}    competencies - [{ skill_id, name }] evaluadas en el último examen
 * @param {number}   threshold    - meta de referencia
 * @param {Map}      styles       - skill_id → { color, dash }
 * @param {string[]} selected     - competencias que se dibujan
 */
const ProgressChart = ({ history, competencies, threshold = 70, styles, selected, evaluationsPath }) => {
  const data = useMemo(() => history.map(point => ({
    when: dateLabel(point.date),
    [AVERAGE.key]: point.overall,
    ...point.skills,
  })), [history]);

  const visible = competencies
    .filter(item => selected.includes(item.skill_id))
    .map(item => ({ key: item.skill_id, label: item.name, ...styles.get(item.skill_id) }));
  const lines = [AVERAGE, ...visible];

  /** «Excel: 40% a 65%»: de la primera a la última medición. */
  const summary = line => {
    const values = data.map(point => point[line.key]).filter(value => value !== null && value !== undefined);
    if (!values.length) return line.label;
    return values.length === 1 ? `${line.label}: ${values[0]}%` : `${line.label}: ${values[0]}% a ${values[values.length - 1]}%`;
  };

  return (
    <SectionBlock title="Tu progreso entre diagnósticos" className="progress-chart-section">
      {history.length < 2 ? (
        <EmptyState
          className="progress-chart__first"
          icon={<LineIcon size={24} />}
          title="Tu evolución empezará aquí"
          description="Con tu segundo diagnóstico verás cómo cambió cada competencia."
          action={evaluationsPath && <Button as={Link} to={evaluationsPath} variant="secondary" size="sm">Ver evaluaciones</Button>}
        />
      ) : (
        <div className="progress-chart-card">
          <div className="progress-chart__plot" role="img" aria-label={`Evolución de ${lines.map(line => line.label).join(", ")} en cada examen diagnóstico`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 14, right: 24, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border-default)" />
                <XAxis dataKey="when" tick={{ fill: "var(--text-secondary)", fontSize: 12 }} axisLine={false} tickLine={false} padding={{ left: 40, right: 40 }} interval="preserveStartEnd" minTickGap={8} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={{ fill: "var(--text-secondary)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <ReferenceLine y={threshold} stroke={GOAL} strokeDasharray="5 4" label={{ value: `Meta ${threshold}%`, position: "insideTopRight", fill: GOAL, fontSize: 11, fontWeight: 500 }} />
                <Tooltip content={<CustomTooltip />} />
                {lines.map(line => (
                  <Line key={line.key} type="linear" dataKey={line.key} name={line.label} stroke={line.color} strokeDasharray={line.dash} strokeWidth={2} dot={{ r: 3.5, fill: line.color }} activeDot={{ r: 6 }} isAnimationActive={false} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="progress-chart__legend" aria-label="Líneas de la gráfica">
            {lines.map(line => <li key={line.key}><LegendLine color={line.color} dash={line.dash} />{summary(line)}</li>)}
          </ul>
        </div>
      )}
    </SectionBlock>
  );
};

export default ProgressChart;
