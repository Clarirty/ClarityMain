import React from 'react';
import { ArrowRight } from 'lucide-react';
import Delta from './Delta';
import { competencyMoves, personSkillMoves } from './metrics';

/** Quién y qué cambió entre el diagnóstico anterior y el último. Solo quienes ya repitieron el examen. */
export default function ChangesPanel({ report }) {
  const repeaters = report.summary.average.repeaters || 0;
  if (!repeaters) return <p className="mr-box mr-empty">Aparecerá cuando alguien repita su diagnóstico.</p>;
  const movers = [...report.movers.people.improved, ...report.movers.people.declined].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const skills = competencyMoves(report);
  return <>
    <p className="mr-note">Compara el último diagnóstico con el anterior, solo para {repeaters === 1 ? 'la persona que respondió ambos' : `las ${repeaters} personas que respondieron ambos`}.</p>
    <section className="mr-section">
      <header className="mr-section__head"><h3>Por persona</h3><small>Mayores cambios</small></header>
      <div className="mr-box">
        <table className="mr-table mr-table--stack">
          <thead><tr><th scope="col">Persona</th><th scope="col">Antes</th><th scope="col">Ahora</th><th scope="col">Cambio</th><th scope="col">Subió en</th><th scope="col">Bajó en</th></tr></thead>
          <tbody>{movers.map(row => {
            const moves = personSkillMoves((report.people || []).find(person => person.id === row.id));
            return <tr key={row.id}>
              <th scope="row">{row.name}</th>
              <td data-label="Antes">{row.previous}%</td>
              <td data-label="Ahora">{row.current}%</td>
              <td data-label="Cambio"><Delta change={row.change} /></td>
              <td data-label="Subió en">{moves.up.join(', ') || '—'}</td>
              <td data-label="Bajó en">{moves.down.join(', ') || '—'}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
    {skills.length > 0 && <section className="mr-section">
      <header className="mr-section__head"><h3>Por competencia</h3></header>
      <div className="mr-box">
        <table className="mr-table mr-table--stack">
          <thead><tr><th scope="col">Competencia</th><th scope="col">Subieron</th><th scope="col">Bajaron</th><th scope="col">Igual</th><th scope="col">Promedio</th></tr></thead>
          <tbody>{skills.map(row => <tr key={row.id}>
            <th scope="row">{row.name}</th>
            <td data-label="Subieron">{row.up}</td>
            <td data-label="Bajaron">{row.down}</td>
            <td data-label="Igual">{row.same}</td>
            <td data-label="Promedio"><span className="mr-courses">{row.previous}% <ArrowRight size={12} aria-label="a" /> {row.current}%</span></td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
  </>;
}
