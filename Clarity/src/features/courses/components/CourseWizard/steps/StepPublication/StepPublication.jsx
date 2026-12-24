import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import CoursePublicationFields from '../../../CoursePublicationFields';
import { estimateCourseHours, formatCourseHours } from '../../../../utils/estimateCourseDuration';
import { hasRecipients, isValidDueDays } from '../../../coursePublication';
import { pieceIssue } from '../StepContent/pieceInfo';
import './StepPublication.css';

const REACH = { public: 'Público', global: 'Global' };

/** Paso 3: modo de publicación, audiencia y plazo, con la lista de lo que falta para publicar. */
export default function StepPublication({ data, onChange, context }) {
  const published = data.status === 'published';
  const checks = [
    ['Título', Boolean(data.title.trim())],
    ['Descripción corta', Boolean(data.description.trim())],
    ['Al menos una competencia', data.competencies.length >= 1 && data.competencies.length <= 3],
    ...(published ? [
      ['Piezas completas', data.content_blocks.length > 0 && !data.content_blocks.some(pieceIssue)],
      ['Destinatarios elegidos', (data.visibility === 'global' || data.audience_company_ids.length > 0) && (context?.role === 'Developer' || hasRecipients(data))],
      ['Plazo para completarlo', isValidDueDays(data.due_days, { required: true })],
    ] : []),
  ];
  const facts = [
    ['Piezas', data.content_blocks.length],
    ['Duración', formatCourseHours(estimateCourseHours(data.content_blocks))],
    ['Alcance', data.status === 'draft' ? 'Borrador' : data.status === 'archived' ? 'Archivado' : REACH[data.visibility] || 'Público'],
  ];
  return (
    <div className="step-publication fade-in">
      <CoursePublicationFields data={data} onChange={onChange} context={context} />
      <aside className="step-publication__summary" aria-label="Listo para publicar">
        <h2>{published ? 'Listo para publicar' : 'Antes de guardar'}</h2>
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
    </div>
  );
}
