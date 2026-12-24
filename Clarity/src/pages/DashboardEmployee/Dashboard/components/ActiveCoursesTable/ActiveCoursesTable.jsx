import React from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui';
import { SectionBlock } from '@/components/layout';
import './ActiveCoursesTable.css';

const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));

const statusOf = (course, now) => {
  if ((course.status || '').toLowerCase() === 'completed') return { label: 'Completado', variant: 'success' };
  if (course.dueAt && Date.parse(course.dueAt) < now) return { label: 'Vencido', variant: 'danger' };
  return { label: 'En curso', variant: 'info' };
};

/** Cursos del empleado: nombre, origen, vencimiento y estado. */
const ActiveCoursesTable = ({ courses }) => {
  const [now] = React.useState(() => Date.now());
  return (
    <SectionBlock title="Cursos activos" action={<Link to="/employee/cursos">Ver todos</Link>}>
      <div className="panel-card panel-card--flush">
        {courses.length === 0 ? (
          <div className="dashboard-data-empty">Aún no tienes cursos inscritos.</div>
        ) : (
          <div className="table-responsive">
            <table className="courses-table">
              <thead>
                <tr>
                  <th scope="col">Curso</th>
                  <th scope="col">Origen</th>
                  <th scope="col">Vence</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {courses.map(course => {
                  const status = statusOf(course, now);
                  return (
                    <tr key={course.id}>
                      <td className="courses-table__name">{course.name}</td>
                      <td className="courses-table__muted">{course.origin}</td>
                      <td className="courses-table__num">{course.dueAt ? shortDate(course.dueAt) : 'Sin vencimiento'}</td>
                      <td><Badge variant={status.variant}>{status.label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SectionBlock>
  );
};

export default ActiveCoursesTable;
