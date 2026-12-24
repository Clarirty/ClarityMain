import React from 'react';
import { Avatar, Badge, Button, InlineEmpty, SlideOver } from '@/components/ui';
import { BookOpen, ClipboardCheck, Layers } from 'lucide-react';
import { formatDate } from '@/lib/formatDate';
import { toneOf } from './bands';
import Delta from './Delta';
import StatusBadge from './StatusBadge';
import { personStatus } from './metrics';
import DiagnosticTrendChart from '@/features/diagnostics/DiagnosticTrendChart/DiagnosticTrendChart';

function courseBadge(course) {
  if (course.status === 'completed') return { variant: 'success', label: 'Completado' };
  if (course.overdue) return { variant: 'danger', label: 'Vencido' };
  return { variant: 'info', label: 'En curso' };
}

/** Cuatro tramos, uno por cada 25 puntos. */
function Meter({ score }) {
  const filled = Math.max(1, Math.ceil(score / 25));
  return <span className={`mr-blocks mr-tone--${toneOf(score)}`} aria-hidden="true">{[1, 2, 3, 4].map(step => <i key={step} className={step <= filled ? 'is-on' : undefined} />)}</span>;
}

/**
 * Ficha de una persona: actividad de aprendizaje, competencias y puntaje y, para
 * auditar, sus diagnósticos y cursos.
 */
export default function WorkerAuditDrawer({ person, threshold = 70, onAssign, onClose }) {
  const status = person && personStatus(person, threshold);
  return (
    <SlideOver
      isOpen={Boolean(person)}
      onClose={onClose}
      title="Ficha de la persona"
      footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}
    >
      {person && (
        <div className="mr-drawer">
          <div className="mr-drawer__who">
            <Avatar name={person.name} size="lg" />
            <div><strong>{person.name}</strong><small>{[person.cargo, person.email].filter(Boolean).join(' · ')}</small></div>
          </div>
          <div><StatusBadge status={status.key} label={status.label} /></div>

          <section>
            <header className="mr-section__head"><h4>Actividad de aprendizaje</h4>{onAssign && <Button variant="secondary" size="sm" onClick={onAssign}>Asignar curso</Button>}</header>
            <dl className="mr-facts">
              <div><dt>Cursos completados</dt><dd>{person.courses.completed} de {person.courses.total}</dd></div>
              <div><dt>Vencidos</dt><dd>{person.courses.overdue}</dd></div>
              <div><dt>Último diagnóstico</dt><dd>{person.overall === null ? (person.pending ? 'Pendiente' : 'Sin examen') : <>{person.overall}% {person.change !== null && <Delta change={person.change} />}</>}</dd></div>
            </dl>
          </section>

          <section>
            <header className="mr-section__head"><h4><Layers size={14} aria-hidden="true" /> Competencias evaluadas ({person.skillDetails.length})</h4></header>
            {person.skillDetails.length === 0 ? (
              <InlineEmpty icon={<Layers size={14} />}>Sin competencias evaluadas todavía.</InlineEmpty>
            ) : (
              <ul className="mr-skills">
                {person.skillDetails.map(skill => (
                  <li key={skill.id}>
                    <div><strong>{skill.name}</strong><small>{skill.score >= threshold ? 'En meta' : `Meta ${threshold}%`} · {skill.score} puntos{Number.isFinite(skill.previous) && skill.previous !== skill.score ? ` (antes ${skill.previous})` : ''}</small></div>
                    <Meter score={skill.score} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <header className="mr-section__head"><h4><ClipboardCheck size={14} aria-hidden="true" /> Historial de diagnósticos ({person.exams.length})</h4></header>
            {person.exams.length === 0 ? (
              <InlineEmpty icon={<ClipboardCheck size={14} />}>
                {person.pending ? 'Tiene un examen diagnóstico pendiente de responder.' : 'Aún no ha completado ningún diagnóstico.'}
              </InlineEmpty>
            ) : (
              <>
                <DiagnosticTrendChart
                  points={person.exams.map((exam, index) => ({ label: `Examen ${index + 1}`, primary: exam.overall, hint: exam.date ? formatDate(exam.date) : undefined }))}
                  primaryName="Resultado general"
                  threshold={threshold}
                  height={180}
                />
                <dl className="mr-facts">
                  {person.exams.map(exam => <div key={exam.version}><dt>Versión {exam.version} · {exam.date ? formatDate(exam.date) : 'Sin fecha'}</dt><dd>{exam.overall}%</dd></div>)}
                </dl>
              </>
            )}
          </section>

          <section>
            <header className="mr-section__head"><h4><BookOpen size={14} aria-hidden="true" /> Formación y cumplimiento ({person.courses.items.length})</h4></header>
            {person.courses.items.length === 0 ? (
              <InlineEmpty icon={<BookOpen size={14} />}>No tiene cursos asignados o iniciados aún.</InlineEmpty>
            ) : (
              <ul className="mr-skills">
                {person.courses.items.map(course => {
                  const badge = courseBadge(course);
                  return (
                    <li key={course.id}>
                      <div><strong>{course.title}</strong><small>Origen: {course.origin}{course.dueAt ? ` · Límite: ${formatDate(course.dueAt)}` : ''}</small></div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </SlideOver>
  );
}
