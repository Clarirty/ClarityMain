import React from 'react';
import { Info } from 'lucide-react';
import { weakestSkill } from './metrics';

const FEW = 5;

/** Un renglón por cargo: cuántos respondieron, el promedio frente a la meta y cuántos tienen brechas. */
export default function CargoTable({ cargos = [], people = [], threshold = 70 }) {
  if (!cargos.length) return <p className="mr-box mr-empty">No hay personas en este corte.</p>;
  return <>
    <div className="mr-box">
      <table className="mr-table mr-table--stack">
        <caption className="mr-sr">Por cargo</caption>
        <thead><tr><th scope="col">Cargo</th><th scope="col">Diagnósticos</th><th scope="col">Promedio / meta</th><th scope="col">Con brechas</th><th scope="col">Punto débil</th></tr></thead>
        <tbody>{cargos.map(cargo => <tr key={cargo.name}>
          <th scope="row">{cargo.name}</th>
          <td data-label="Diagnósticos"><span className="mr-courses">{cargo.assessed} de {cargo.people}{cargo.assessed > 0 && cargo.assessed < FEW && <small className="mr-few"><Info size={12} aria-hidden="true" /> Pocos datos</small>}</span></td>
          <td data-label="Promedio / meta">{cargo.average === null ? <span className="mr-muted">Sin diagnóstico</span> : `${cargo.average}% / ${threshold}%`}</td>
          <td data-label="Con brechas">{cargo.assessed > 0 ? cargo.atRisk : <span className="mr-muted">—</span>}</td>
          <td data-label="Punto débil">{weakestSkill(people.filter(person => person.cargo === cargo.name)) || '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="mr-note">«Pocos datos»: menos de {FEW} diagnósticos. El promedio puede moverse mucho con una sola persona.</p>
  </>;
}
