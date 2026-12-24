import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';

/** Lo que falta para publicar (o para enviar a revisión) y los datos del curso, a un lado del paso 3. */
export default function PublishSummary({ title, checks, facts }) {
  return (
    <aside className="step-publication__summary" aria-label="Listo para publicar">
      <h2>{title}</h2>
      <ul>
        {checks.map(([label, done]) => (
          <li key={label} className={done ? 'is-done' : ''}>
            {done ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
            <span>{label}</span>
            <small>{done ? 'Listo' : 'Falta'}</small>
          </li>
        ))}
      </ul>
      <dl>
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </aside>
  );
}
