import React from 'react';
import ReportCard, { CardEmpty } from './ReportCard';
import Delta from './Delta';
import { toneOf } from './bands';

/** Resumen por área de competencia: promedio actual, cambio y personas con brecha. */
export default function AreasPanel({ areas = [] }) {
  return (
    <ReportCard
      title="Por área de competencia"
      subtitle="Resultado y cambio de cada área."
    >
      {areas.length ? (
        <table className="mr-table">
          <thead>
            <tr>
              <th scope="col">Área</th>
              <th scope="col">Promedio</th>
              <th scope="col">Con brechas</th>
            </tr>
          </thead>
          <tbody>
            {areas.map(area => (
              <tr key={area.name}>
                <th scope="row">
                  <b>{area.name}</b>
                  <small>{area.results} evaluaciones de competencia</small>
                </th>
                <td>
                  <span className="mr-table__score">
                    <span className={`mr-pill mr-tone--${toneOf(area.current)}`}>{area.current}%</span>
                    <Delta change={area.change} />
                  </span>
                </td>
                <td>
                  <span className={area.peopleBelow ? 'is-bad' : 'is-good'}>
                    {area.peopleBelow} {area.peopleBelow === 1 ? 'persona' : 'personas'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <CardEmpty>No hay áreas evaluadas en este corte.</CardEmpty>}
    </ReportCard>
  );
}
