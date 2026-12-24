import React, { useMemo } from "react";
import { SectionBlock } from "@/components/layout";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import "./ProgressChart.css";

// La meta en gris oscuro: el naranja queda para la racha.
const GOAL = "var(--text-secondary)";

const dateLabel = value => new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" }).format(new Date(value));

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="tooltip-label">{label} · {payload[0].payload.when}</p>
      {payload.map(entry => (
        <p key={entry.dataKey} className="tooltip-value" style={{ color: entry.color }}>
          {entry.name}: <strong>{entry.value ?? "—"}%</strong>
        </p>
      ))}
    </div>
  );
};

/** Etiqueta del eje en dos líneas ("Examen 2" y la fecha), para que quepa en pantallas angostas. */
const ExamTick = ({ x, y, payload, data }) => (
  <text x={x} y={y + 12} textAnchor="middle" fill="var(--text-muted)" fontSize={12}>
    <tspan x={x}>{payload.value}</tspan>
    <tspan x={x} dy={15} fill="var(--text-muted)" fontSize={11}>{data[payload.index]?.when}</tspan>
  </text>
);

/** Muestra de la línea (color y trazo) para la leyenda. */
const LegendLine = ({ color, dash }) => (
  <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
    <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash} strokeLinecap="round" />
  </svg>
);

/**
 * ProgressChart — "Evolución por examen": una línea por cada competencia marcada en la lista de arriba, a lo
 * largo de los exámenes diagnósticos, con la meta como referencia. No tiene botones propios: lo que se ve lo
 * decide la lista (al entrar, las competencias más bajas). La línea general está en el panel principal.
 *
 * @param {Array}    history      - [{ id, version, date, overall, skills: { skillId: % } }]
 * @param {Array}    competencies - [{ skill_id, name }] evaluadas en el último examen
 * @param {number}   threshold    - meta de referencia
 * @param {Map}      styles       - skill_id → { color, dash }
 * @param {string[]} selected     - competencias que se dibujan
 */
const ProgressChart = ({ history, competencies, threshold = 70, styles, selected }) => {
  const data = useMemo(() => history.map((point, index) => ({
    exam: `Examen ${index + 1}`,
    when: dateLabel(point.date),
    ...point.skills,
  })), [history]);

  const visible = competencies
    .filter(item => selected.includes(item.skill_id))
    .map(item => ({ key: item.skill_id, label: item.name, ...styles.get(item.skill_id) }));

  return (
    <SectionBlock title="Tu progreso entre diagnósticos" className="progress-chart-section">
    <div className="progress-chart-card">
      <div className="chart-header">
        <p className="chart-subtitle">
          {history.length === 1
            ? "Tu punto de partida en cada competencia. Con tu próximo examen verás cuáles suben y cuáles bajan."
            : "Las competencias que marques en la lista. Al entrar ves las más bajas."}
        </p>
      </div>

      {visible.length ? (
        <>
          <div className="progress-chart__plot" role="img" aria-label={`Evolución de ${visible.map(line => line.label).join(", ")} en cada examen diagnóstico`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 14, right: 24, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border-default)" />
                <XAxis dataKey="exam" tick={<ExamTick data={data} />} height={42} axisLine={false} tickLine={false} padding={{ left: 40, right: 40 }} interval="preserveStartEnd" minTickGap={8} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <ReferenceLine y={threshold} stroke={GOAL} strokeDasharray="5 4" label={{ value: `Meta ${threshold}%`, position: "insideTopRight", fill: GOAL, fontSize: 11, fontWeight: 500 }} />
                <Tooltip content={<CustomTooltip />} />
                {visible.map(line => (
                  <Line key={line.key} type="monotone" dataKey={line.key} name={line.label} stroke={line.color} strokeDasharray={line.dash} strokeWidth={2} dot={{ r: 3.5, fill: line.color }} activeDot={{ r: 6 }} isAnimationActive={false} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="progress-chart__legend" aria-label="Competencias en la gráfica">
            {visible.map(line => <li key={line.key}><LegendLine color={line.color} dash={line.dash} />{line.label}</li>)}
          </ul>
        </>
      ) : (
        <p className="progress-chart__empty">Toca una competencia de la lista para ver su evolución aquí.</p>
      )}
    </div>
    </SectionBlock>
  );
};

export default ProgressChart;
