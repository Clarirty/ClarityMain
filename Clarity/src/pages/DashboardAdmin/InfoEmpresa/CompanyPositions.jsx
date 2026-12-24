import React from "react";

/** Cargos registrados y cuántas personas tiene cada uno. */
export default function CompanyPositions({ positions, members }) {
  const rows = positions
    .map((position) => ({ ...position, people: members.filter((member) => member.cargo === position.name).length }))
    .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name, "es"));
  return (
    <section className="company-section" aria-labelledby="company-positions-title">
      <header className="company-section__head"><h2 id="company-positions-title">Cargos</h2></header>
      {rows.length === 0 ? <p className="company-box company-empty">Aún no hay cargos registrados.</p> : (
        <div className="company-box">
          <table className="company-table">
            <thead><tr><th scope="col">Cargo</th><th scope="col">Personas</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id}><th scope="row">{row.name}</th><td>{row.people}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
