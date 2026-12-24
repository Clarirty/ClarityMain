import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui';
import { SectionBlock } from '@/components/layout';
import './ActiveCoursesTable.css';

const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(new Date(value)).replace(' de ', ' ').replace('.', '');
const SOON_DAYS = 7;

const statusOf = (course, now) => {
  if ((course.status || '').toLowerCase() === 'completed') return { label: 'Completado', variant: 'success', Icon: CheckCircle2 };
  if (course.dueAt && Date.parse(course.dueAt) < now) return { label: 'Vencido', variant: 'danger', Icon: Clock };
  if (course.dueAt && Date.parse(course.dueAt) - now <= SOON_DAYS * 86400000) return { label: 'Por vencer', variant: 'warning', Icon: Clock };
  return { label: 'En curso', variant: 'info', Icon: LoaderCircle };
};

/**
 * Cursos del empleado: nombre, avance, vencimiento y estado. El avance viene del catálogo de aprendizaje
 * (`progress`: id de inscripción → porcentaje); si todavía no llegó, se muestra un guion.
 */
const ActiveCoursesTable = ({ courses, progress = {} }) => {
  const [now] = React.useState(() => Date.now());
  return (
    <SectionBlock title="Cursos activos" action={<Link to="/employee/cursos">Ver todos</Link>}>
      <div className="panel-card panel-card--flush">
        {courses.length === 0 ? (
          <div className="dashboard-data-empty">Aún no tienes cursos inscritos.</div>
        ) : (
          <table className="courses-table">
            <thead>
              <tr>
                <th scope="col">Curso</th>
                <th scope="col">Avance</th>
                <th scope="col">Vence</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {courses.map(course => {
                const status = statusOf(course, now);
                const percent = course.status === 'Completed' ? 100 : progress[course.id];
                return (
                  <tr key={course.id}>
                    <td className="courses-table__name">{course.name}</td>
                    <td data-label="Avance">
                      {percent === undefined ? <span className="courses-table__muted">—</span> : (
                        <span className="courses-table__progress">
                          <span className="courses-table__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`Avance de ${course.name}`}><span style={{ width: `${percent}%` }} /></span>
                          <span className="courses-table__percent">{percent} %</span>
                        </span>
                      )}
                    </td>
                    <td className="courses-table__num" data-label="Vence">{course.dueAt ? shortDate(course.dueAt) : 'Sin fecha'}</td>
                    <td data-label="Estado"><Badge variant={status.variant} dot={false}><status.Icon size={12} aria-hidden="true" />{status.label}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </SectionBlock>
  );
};

export default ActiveCoursesTable;
