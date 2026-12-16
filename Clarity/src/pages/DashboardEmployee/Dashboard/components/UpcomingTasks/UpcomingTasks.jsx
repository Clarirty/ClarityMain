import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, ClipboardList, LayoutTemplate } from 'lucide-react';
import './UpcomingTasks.css';

const getIconForType = (type) => {
  switch (type) {
    case 'urgent': return <AlertTriangle size={18} />;
    case 'course': return <BookOpen size={18} />;
    case 'exam': return <ClipboardList size={18} />;
    default: return <LayoutTemplate size={18} />;
  }
};

/**
 * UpcomingTasks — Lista agrupada por fecha de las próximas tareas/actividades del empleado.
 *
 * @param {Array} tasks - Lista de tareas a realizar próximamente
 */
const UpcomingTasks = ({ tasks }) => {
  // Agrupa por fecha límite; lo que no tiene fecha (la define el administrador de la empresa) va al final.
  const NO_DATE = 'sin-fecha';
  const groupedTasks = tasks.reduce((acc, task) => {
    const key = task.date || NO_DATE;
    if (!acc[key]) acc[key] = [];
    acc[key].push(task);
    return acc;
  }, {});

  return (
    <div className="panel-card upcoming-tasks-container">
      <h3>Próximas Tareas</h3>
      <div className="tasks-list">
        {!tasks.length ? <div className="dashboard-data-empty">No tienes cursos ni exámenes pendientes.</div> : Object.entries(groupedTasks).map(([date, dateTasks]) => (
          <div key={date} className="task-date-group">
            <div className="task-date-header">{date === NO_DATE ? 'Sin fecha límite' : new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(date))}</div>
            <div className="task-items-wrapper">
              {dateTasks.map((task) => (
                <div key={task.id} className="task-item">
                  <div className="task-icon">
                    {getIconForType(task.type)}
                  </div>
                  <div className="task-details">
                    <span className="task-title">{task.title}</span>
                    <span className="task-subtitle">{task.subtitle}</span>
                  </div>
                  {task.type === 'exam' ? <Link className="task-time task-link" to="/employee/evaluaciones">Responder</Link> : <div className="task-time">{task.date ? 'Vence' : ''}</div>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default UpcomingTasks;
