import React from 'react';
import ReportCard, { CardEmpty } from './ReportCard';
import Delta from './Delta';
import { toneOf } from './bands';

/** Un renglón por cargo: cuántas personas, el promedio y cuántas tienen brechas. */
export default function CargoTable({ cargos }) {
  return (
    <ReportCard className="mr-card--cargos" title="Por cargo" subtitle="Dónde se concentran las brechas.">
      {cargos.length ? (
        <table className="mr-table">
          <thead>
            <tr><th scope="col">Cargo</th><th scope="col">Promedio</th><th scope="col">Con brechas</th></tr>
          </thead>
          <tbody>
            {cargos.map(cargo => (
              <tr key={cargo.name}>
                <th scope="row">
                  <b>{cargo.name}</b>
                  <small>{cargo.people} {cargo.people === 1 ? 'persona' : 'personas'}{cargo.pending > 0 ? ` · ${cargo.pending} pendiente${cargo.pending === 1 ? '' : 's'}` : ''}</small>
                </th>
                <td>
                  {cargo.average === null
                    ? <span className="mr-muted">Sin diagnóstico</span>
                    : <span className="mr-table__score"><span className={`mr-pill mr-tone--${toneOf(cargo.average)}`}>{cargo.average}%</span><Delta change={cargo.change} /></span>}
                </td>
                <td>{cargo.assessed > 0 ? <span className={cargo.atRisk ? 'is-bad' : 'is-good'}>{cargo.atRisk} de {cargo.assessed}</span> : <span className="mr-muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <CardEmpty>No hay personas en este corte.</CardEmpty>}
    </ReportCard>
  );
}
