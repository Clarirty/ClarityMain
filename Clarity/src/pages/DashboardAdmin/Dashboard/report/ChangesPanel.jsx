import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import ReportCard, { CardEmpty } from './ReportCard';

const MAX = 3;

function Group({ kind, rows }) {
  const up = kind === 'up';
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <div className={`mr-change mr-change--${kind}`}>
      <h5><Icon size={15} aria-hidden="true" />{up ? 'Mejoraron' : 'Empeoraron'}</h5>
      {rows.length ? (
        <ul>
          {rows.slice(0, MAX).map(row => (
            <li key={row.id}>
              <span className="mr-change__name">{row.name}</span>
              <span className="mr-change__range">{row.previous}% → {row.current}%</span>
              <b>{up ? '+' : '−'}{Math.abs(row.change)}</b>
            </li>
          ))}
        </ul>
      ) : <p className="mr-change__none">{up ? 'Ninguna mejora todavía.' : 'Ningún retroceso.'}</p>}
    </div>
  );
}

/** Quién y qué cambió entre el diagnóstico anterior y el último: lo que mejoró y lo que empeoró. */
export default function ChangesPanel({ movers, repeaters }) {
  return (
    <ReportCard
      className="mr-card--changes"
      title="¿Qué cambió desde el diagnóstico anterior?"
      subtitle="Solo cuenta a las personas que ya repitieron el examen."
    >
      {repeaters === 0 ? (
        <CardEmpty>Aparecerá cuando alguien repita su diagnóstico.</CardEmpty>
      ) : (
        <div className="mr-changes">
          <section aria-label="Cambios por persona">
            <h4>Personas</h4>
            <Group kind="down" rows={movers.people.declined} />
            <Group kind="up" rows={movers.people.improved} />
          </section>
          <section aria-label="Cambios por competencia">
            <h4>Competencias</h4>
            <Group kind="down" rows={movers.competencies.declined} />
            <Group kind="up" rows={movers.competencies.improved} />
          </section>
        </div>
      )}
    </ReportCard>
  );
}
