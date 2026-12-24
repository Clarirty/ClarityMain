import React from 'react';
import { CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import './DiagnosticTrendChart.css';

const PRIMARY = 'var(--accent)';
const COMPARE = 'var(--ink-400)';
// La meta va en gris oscuro: el naranja queda reservado para la racha.
const GOAL = 'var(--text-secondary)';

const percent = value => (value === null || value === undefined ? '—' : `${value}%`);

function TrendTooltip({ active, payload, primaryName, compareName }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="diagnostic-trend__tooltip">
      <strong>{point.label}</strong>
      {point.hint && <small>{point.hint}</small>}
      <span style={{ color: PRIMARY }}>{primaryName}: <b>{percent(point.primary)}</b></span>
      {compareName && point.compare !== null && point.compare !== undefined && <span style={{ color: 'var(--text-secondary)' }}>{compareName}: <b>{percent(point.compare)}</b></span>}
    </div>
  );
}

/**
 * DiagnosticTrendChart — línea con el resultado general de cada examen
 * diagnóstico, en orden, con la meta como referencia punteada. Opcionalmente
 * una segunda línea gris para comparar (por ejemplo, el promedio del equipo).
 *
 * @param {Array<{ label: string, primary: number|null, compare?: number|null, hint?: string }>} points
 * @param {string} primaryName - nombre de la línea principal ("Tú", "Equipo", el nombre de la persona)
 * @param {string} [compareName] - nombre de la línea de comparación; sin él no se dibuja
 * @param {number} [threshold=70] - meta de referencia
 * @param {number} [height=220]
 */
export default function DiagnosticTrendChart({ points, primaryName, compareName, threshold = 70, height = 220 }) {
  if (!points?.length) return null;
  const description = points.map(point => `${point.label}: ${percent(point.primary)}`).join(', ');
  return (
    <div className="diagnostic-trend" role="img" aria-label={`${primaryName} por examen diagnóstico. ${description}. Meta ${threshold}%.`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 26, right: 28, bottom: 4, left: -18 }}>
          <CartesianGrid vertical={false} stroke="var(--border-default)" />
          <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} padding={{ left: 24, right: 24 }} interval={0} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
          <ReferenceLine y={threshold} stroke={GOAL} strokeDasharray="5 4" label={{ value: `Meta ${threshold}%`, position: 'insideTopRight', fill: GOAL, fontSize: 11, fontWeight: 500 }} />
          <Tooltip content={<TrendTooltip primaryName={primaryName} compareName={compareName} />} />
          {compareName && <Line type="monotone" dataKey="compare" name={compareName} stroke={COMPARE} strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3, fill: COMPARE }} isAnimationActive={false} connectNulls />}
          <Line type="monotone" dataKey="primary" name={primaryName} stroke={PRIMARY} strokeWidth={2} dot={{ r: 4, fill: PRIMARY, stroke: 'var(--surface-card)', strokeWidth: 2 }} activeDot={{ r: 7 }} isAnimationActive={false} connectNulls>
            <LabelList dataKey="primary" position="top" offset={10} formatter={percent} style={{ fill: PRIMARY, fontSize: 12, fontWeight: 600 }} />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
