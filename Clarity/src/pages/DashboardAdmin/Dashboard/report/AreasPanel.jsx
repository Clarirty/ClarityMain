import React from 'react';
import Delta from './Delta';
import { weakestSkill } from './metrics';

/** Barra por área con la marca de la meta, y debajo la tabla con el cambio, el reparto y el punto débil. */
export default function AreasPanel({ areas = [], people = [], threshold = 70 }) {
  if (!areas.length) return <p className="mr-box mr-empty">No hay áreas evaluadas en este corte.</p>;
  return <>
    <figure className="mr-box mr-bars">
      <ul>
        {areas.map(area => <li key={area.name}>
          <span>{area.name}</span>
          <div role="img" aria-label={`${area.name}: ${area.current}%, meta ${threshold}%`}>
            <i style={{ width: `${area.current}%` }} />
            <em style={{ left: `${threshold}%` }} />
          </div>
          <b>{area.current}%</b>
        </li>)}
      </ul>
      <figcaption><span><i className="is-average" />Promedio</span><span><i className="is-goal" />Meta {threshold}% (marca vertical)</span></figcaption>
    </figure>
    <div className="mr-box">
      <table className="mr-table mr-table--stack">
        <caption className="mr-sr">Por área de competencia</caption>
        <thead><tr><th scope="col">Área</th><th scope="col">Resultados</th><th scope="col">Promedio / meta</th><th scope="col">Cambio</th><th scope="col">Niveles</th><th scope="col">Punto débil</th></tr></thead>
        <tbody>{areas.map(area => {
          const bands = area.bands || {};
          return <tr key={area.name}>
            <th scope="row">{area.name}</th>
            <td data-label="Resultados">{area.results}</td>
            <td data-label="Promedio / meta">{area.current}% / {threshold}%</td>
            <td data-label="Cambio">{area.change === null ? <span className="mr-muted">—</span> : <Delta change={area.change} />}</td>
            <td data-label="Niveles">
              <span className="mr-levels">
                <span className="mr-split" aria-hidden="true">{[['ok', 'goal'], ['mid', 'improve'], ['low', 'attention']].filter(([band]) => bands[band] > 0).map(([band, key]) => <span key={band} className={`is-${key}`} style={{ flexGrow: bands[band] }} />)}</span>
                <small>{area.peopleBelow} {area.peopleBelow === 1 ? 'persona' : 'personas'} bajo la meta</small>
              </span>
            </td>
            <td data-label="Punto débil">{weakestSkill(people, area.name) || '—'}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </>;
}
