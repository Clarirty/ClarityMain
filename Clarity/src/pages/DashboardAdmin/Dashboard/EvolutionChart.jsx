import React from 'react';

const TICKS = [0, 25, 50, 75, 100];

/** Una línea por serie: el círculo vacío es el diagnóstico anterior y el lleno, el actual. */
function Track({ values, kind, label }) {
  if (!values) return null;
  const { now, before } = values;
  const has = Number.isFinite(before);
  return <div className={`evolution__track is-${kind}`} title={`${label}: ${has ? `antes ${before}%, ` : ''}ahora ${now}%`}>
    {has && <><span className="evolution__line" style={{ left: `${Math.min(before, now)}%`, width: `${Math.abs(now - before)}%` }} /><i className="evolution__dot is-before" style={{ left: `${before}%` }} /></>}
    <i className="evolution__dot" style={{ left: `${now}%` }} />
    <span className="sr-only">{`${label}: ${has ? `antes ${before}%, ` : ''}ahora ${now}%`}</span>
  </div>;
}

export default function EvolutionChart({ rows, teamName = 'Equipo', personName, repeaters }) {
  return <div className="evolution">
    <ul>
      {rows.map(row => <li key={row.area}>
        <span className="evolution__area">{row.area}</span>
        <div>
          <Track values={row.team} kind="team" label={`${row.area}, ${teamName}`} />
          {personName && <Track values={row.person} kind="person" label={`${row.area}, ${personName}`} />}
        </div>
      </li>)}
    </ul>
    <div className="evolution__axis" aria-hidden="true"><span /><div>{TICKS.map(tick => <span key={tick} style={{ left: `${tick}%` }}>{tick}%</span>)}</div></div>
    <p className="evolution__legend">
      <span><i className="is-team" />{teamName}</span>
      {personName && <span><i className="is-person" />{personName}</span>}
      <span>Círculo vacío: diagnóstico anterior · lleno: actual</span>
    </p>
    {repeaters > 0 && <p className="evolution__note">Solo cuenta a las {repeaters === 1 ? 'personas con dos diagnósticos: 1' : `${repeaters} personas con dos diagnósticos`}.</p>}
  </div>;
}
