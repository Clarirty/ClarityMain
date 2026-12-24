import React from 'react';
import { ArrowDown, ArrowUp, Equal } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { decisionRows } from './metrics';

const PRIORITY = {
  high: { variant: 'danger', label: 'Alta', icon: ArrowUp },
  medium: { variant: 'warning', label: 'Media', icon: Equal },
  low: { variant: 'neutral', label: 'Baja', icon: ArrowDown },
};

/** «Radar de decisiones»: qué competencia reforzar primero. */
export default function DecisionTable({ report, onAssign }) {
  const rows = decisionRows(report).slice(0, 5);
  if (!rows.length) return null;
  return <section className="mr-section" aria-labelledby="mr-decisions-title">
    <header className="mr-section__head"><h3 id="mr-decisions-title">Radar de decisiones</h3><small>Ordenado por personas × puntos que faltan</small></header>
    <div className="mr-box">
      <table className="mr-table mr-table--stack">
        <thead><tr><th scope="col">Competencia</th><th scope="col">Área</th><th scope="col">Personas bajo meta</th><th scope="col">Prioridad</th>{onAssign && <th scope="col">Decisión sugerida</th>}</tr></thead>
        <tbody>{rows.map(row => {
          const { variant, label, icon: Icon } = PRIORITY[row.priority];
          return <tr key={row.id}>
            <th scope="row">{row.name}</th>
            <td data-label="Área">{row.area}</td>
            <td data-label="Personas bajo meta">{row.below} de {row.people}</td>
            <td data-label="Prioridad"><Badge variant={variant}><Icon size={12} aria-hidden="true" /> {label}</Badge></td>
            {onAssign && <td data-label="Decisión sugerida"><Button variant="ghost" size="sm" onClick={onAssign}>Asignar curso</Button></td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
