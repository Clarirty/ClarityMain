import React from 'react';
import { Badge, InlineEmpty, SlideOver } from '@/components/ui';
import { BookOpen, ClipboardCheck, Layers } from 'lucide-react';
import { formatDate } from '@/lib/formatDate';
import { THRESHOLD, toneOf } from './bands';
import Delta from './Delta';
import DiagnosticTrendChart from '@/features/diagnostics/DiagnosticTrendChart/DiagnosticTrendChart';

function courseBadge(course) {
  if (course.status === 'completed') return { variant: 'success', label: 'Completado' };
  if (course.overdue) return { variant: 'danger', label: 'Vencido' };
  return { variant: 'info', label: 'En curso' };
}

/**
 * WorkerAuditDrawer — trazabilidad completa de un trabajador: evolución entre
 * diagnósticos, desglose por competencia (brechas <70%) y cursos asignados.
 */
export default function WorkerAuditDrawer({ person, onClose }) {
  return (
    <SlideOver
      isOpen={Boolean(person)}
      onClose={onClose}
      size="lg"
      title={person?.name || 'Detalle del trabajador'}
      description={person ? `${person.cargo}${person.email ? ` · ${person.email}` : ''}` : undefined}
    >
      {person && (
        <div className="mr-drawer">
          <div className="mr-drawer__kpis">
            <div>
              <span>Último diagnóstico</span>
              <strong>{person.overall === null ? (person.pending ? 'Pendiente' : 'Sin examen') : `${person.overall}%`}</strong>
            </div>
            <div>
              <span>Cambio</span>
              <strong>{person.change === null ? '—' : <Delta change={person.change} />}</strong>
            </div>
            <div>
              <span>Brechas (&lt;{THRESHOLD}%)</span>
              <strong className={person.gapsCount > 0 ? 'is-bad' : 'is-good'}>
                {person.overall === null ? '—' : person.gapsCount}
              </strong>
            </div>
            <div>
              <span>Cursos</span>
              <strong>{person.courses.completed} comp · {person.courses.active} act</strong>
            </div>
          </div>

          <section className="mr-drawer__section">
            <h4><ClipboardCheck size={15} aria-hidden="true" /> Historial de diagnósticos ({person.exams.length})</h4>
            {person.exams.length === 0 ? (
              <InlineEmpty icon={<ClipboardCheck size={14} />}>
                {person.pending ? 'Tiene un examen diagnóstico pendiente de responder.' : 'Aún no ha completado ningún diagnóstico.'}
              </InlineEmpty>
            ) : (
              <>
              <DiagnosticTrendChart
                points={person.exams.map((exam, index) => ({ label: `Examen ${index + 1}`, primary: exam.overall, hint: exam.date ? formatDate(exam.date) : undefined }))}
                primaryName="Resultado general"
                threshold={THRESHOLD}
                height={200}
              />
              <ol className="mr-drawer__timeline">
                {person.exams.map(exam => (
                  <li key={exam.version}>
                    <div className="mr-drawer__timeline-head">
                      <strong>Versión {exam.version}</strong>
                      <span>{exam.date ? formatDate(exam.date) : 'Sin fecha'}</span>
                      <span className={`mr-pill mr-tone--${toneOf(exam.overall)}`}>{exam.overall}%</span>
                    </div>
                    <div className="mr-drawer__bar">
                      <span className={`mr-tone--${toneOf(exam.overall)}`} style={{ width: `${exam.overall}%` }} />
                    </div>
                  </li>
                ))}
              </ol>
              </>
            )}
          </section>

          <section className="mr-drawer__section">
            <h4><Layers size={15} aria-hidden="true" /> Competencias evaluadas ({person.skillDetails.length})</h4>
            {person.skillDetails.length === 0 ? (
              <InlineEmpty icon={<Layers size={14} />}>Sin competencias evaluadas todavía.</InlineEmpty>
            ) : (
              <ul className="mr-drawer__skills">
                {person.skillDetails.map(skill => {
                  const diff = skill.previous === null ? null : skill.score - skill.previous;
                  return (
                    <li key={skill.id}>
                      <div>
                        <strong>{skill.name}</strong>
                        <small>{skill.area}</small>
                      </div>
                      <div className="mr-drawer__skill-right">
                        {diff !== null && <Delta change={diff} />}
                        <span className={`mr-pill mr-tone--${toneOf(skill.score)}`}>{skill.score}%</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="mr-drawer__section">
            <h4><BookOpen size={15} aria-hidden="true" /> Formación y cumplimiento ({person.courses.items.length})</h4>
            {person.courses.items.length === 0 ? (
              <InlineEmpty icon={<BookOpen size={14} />}>No tiene cursos asignados o iniciados aún.</InlineEmpty>
            ) : (
              <ul className="mr-drawer__courses">
                {person.courses.items.map(course => {
                  const badge = courseBadge(course);
                  return (
                    <li key={course.id}>
                      <div>
                        <strong>{course.title}</strong>
                        <small>
                          Origen: {course.origin}
                          {course.dueAt ? ` · Límite: ${formatDate(course.dueAt)}` : ''}
                        </small>
                      </div>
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
