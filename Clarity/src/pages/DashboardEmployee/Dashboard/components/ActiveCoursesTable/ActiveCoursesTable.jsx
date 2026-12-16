import React from 'react';
import { BookOpen } from 'lucide-react';
import './ActiveCoursesTable.css';

/**
 * ActiveCoursesTable — Tabla que lista los cursos actualmente en progreso por el empleado.
 *
 * @param {Array} courses - Lista de cursos activos
 */
const ActiveCoursesTable = ({ courses }) => {
  const getStatusLabel = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'ongoing') return 'En curso';
    if (s === 'completed') return 'Completado';
    return status;
  };

  return (
    <div className="panel-card active-courses-container">
      <h3>Cursos Activos</h3>
      <div className="table-responsive">
        <table className="courses-table">
          <thead>
            <tr>
              <th>Nombre del Curso</th>
              <th>Origen</th>
              <th>Vence</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {courses.length === 0 ? (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', padding: '40px', color: 'var(--ink-500)' }}>
                  Aún no tienes cursos inscritos.
                </td>
              </tr>
            ) : (
              courses.map((course) => (
                <tr key={course.id}>
                  <td>
                    <div className="course-name-cell">
                      <div className="course-icon-badge">
                        <BookOpen size={16} />
                      </div>
                      <span className="course-title-text">{course.name}</span>
                    </div>
                  </td>
                  <td className="lessons-text">{course.origin}</td>
                  <td className="lessons-text">{course.dueAt ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(course.dueAt)) : 'Sin vencimiento'}</td>
                  <td>
                    <span className={`status-badge status-badge--${course.status.toLowerCase()}`}>
                      {getStatusLabel(course.status)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ActiveCoursesTable;
