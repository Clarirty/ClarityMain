import React from 'react';
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from 'recharts';

const short = value => value.length > 18 ? `${value.slice(0, 17)}…` : value;

export default function DecisionRadar({ rows, personName }) {
  if (rows.length < 3) return <div className="decision-radar__bars" role="img" aria-label={rows.map(row => `${row.area}: ${row.score}%`).join(', ')}>
    {rows.map(row => <div key={row.area} className="decision-radar__bar"><span>{row.area}{personName && <small> · Equipo {row.team}%</small>}</span><strong>{row.score}%</strong><div><i style={{ width: `${row.score}%` }} /></div></div>)}
  </div>;

  const data = rows;
  return <div className="decision-radar__plot" role="img" aria-label={rows.map(row => `${row.area}: ${personName ? `${personName} ${row.score}%, equipo ${row.team}%` : `${row.score}%`}`).join(', ')}>
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart data={data} outerRadius="66%" margin={{ top: 28, right: 44, bottom: 28, left: 44 }}>
        <PolarGrid stroke="var(--border-default)" />
        <PolarAngleAxis dataKey="area" tickFormatter={short} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
        <PolarRadiusAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} />
        {personName && <Radar name="Equipo" dataKey="team" stroke="var(--ink-400)" fill="none" strokeWidth={1.5} strokeDasharray="4 3" />}
        <Radar name={personName || 'Equipo'} dataKey="score" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.1} strokeWidth={2} dot={{ r: 3, fill: 'var(--chart-1)' }} isAnimationActive={false} />
        <Tooltip formatter={(value, name) => [`${value}%`, name]} />
      </RadarChart>
    </ResponsiveContainer>
  </div>;
}
