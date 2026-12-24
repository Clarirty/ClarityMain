import React, { useState } from 'react';
import { Table2 } from 'lucide-react';
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from 'recharts';

const short = value => value.length > 18 ? `${value.slice(0, 17)}…` : value;

function RadarTable({ rows, personName, threshold }) {
  return <table className="decision-radar__table">
    <thead><tr><th scope="col">Área</th><th scope="col">{personName || 'Equipo'}</th>{personName && <th scope="col">Equipo</th>}<th scope="col">Meta</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.area}><th scope="row">{row.area}</th><td>{row.score}%</td>{personName && <td>{row.team}%</td>}<td>{threshold}%</td></tr>)}</tbody>
  </table>;
}

export default function DecisionRadar({ rows, personName, teamName = 'Equipo', threshold = 70 }) {
  const [asTable, setAsTable] = useState(false);
  const label = rows.map(row => `${row.area}: ${personName ? `${personName} ${row.score}%, equipo ${row.team}%` : `${row.score}%`}`).join(', ');
  const data = rows.map(row => ({ ...row, goal: threshold }));
  return <>
    {rows.length < 3
      ? <div className="decision-radar__bars" role="img" aria-label={label}>
        {rows.map(row => <div key={row.area} className="decision-radar__bar"><span>{row.area}{personName && <small> · Equipo {row.team}%</small>}</span><strong>{row.score}%</strong><div><i style={{ width: `${row.score}%` }} /></div></div>)}
      </div>
      : <div className="decision-radar__plot" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="70%" margin={{ top: 24, right: 44, bottom: 24, left: 44 }}>
            <PolarGrid stroke="var(--border-default)" />
            <PolarAngleAxis dataKey="area" tickFormatter={short} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} />
            <Radar name="Meta" dataKey="goal" stroke="var(--chart-2)" fill="none" strokeWidth={1.5} strokeDasharray="4 3" isAnimationActive={false} />
            <Radar name={personName || teamName} dataKey="score" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.1} strokeWidth={2} dot={{ r: 3, fill: 'var(--chart-1)' }} isAnimationActive={false} />
            <Tooltip formatter={(value, name) => [`${value}%`, name]} />
          </RadarChart>
        </ResponsiveContainer>
      </div>}
    <div className="admin-dashboard__legend">
      <span><i className="is-current" />{personName || teamName}</span>
      {rows.length >= 3 && <span><i className="is-goal" />Meta: {threshold}% (punteada)</span>}
    </div>
    <button type="button" className="decision-radar__toggle" aria-expanded={asTable} onClick={() => setAsTable(value => !value)}><Table2 size={14} aria-hidden="true" />{asTable ? 'Ocultar la tabla' : 'Ver datos en tabla'}</button>
    {asTable && <RadarTable rows={rows} personName={personName} threshold={threshold} />}
  </>;
}
