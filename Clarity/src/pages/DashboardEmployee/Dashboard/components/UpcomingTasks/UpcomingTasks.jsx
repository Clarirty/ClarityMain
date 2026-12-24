import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui';
import { SectionBlock } from '@/components/layout';
import './UpcomingTasks.css';

const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(new Date(value)).replace(' de ', ' ').replace('.', '');
const SOON_DAYS = 7;

/** Próximas tareas: cursos obligatorios y examen pendiente, ordenados por fecha límite. */
const UpcomingTasks = ({ tasks }) => {
  const [now] = useState(() => Date.now());
  const dateOf = task => {
    if (task.type === 'urgent') return <Badge variant="danger" dot={false}><Clock size={12} aria-hidden="true" />{task.date ? shortDate(task.date) : 'Vencido'}</Badge>;
    if (task.date && Date.parse(task.date) - now <= SOON_DAYS * 86400000) return <Badge variant="warning" dot={false}><Clock size={12} aria-hidden="true" />{shortDate(task.date)}</Badge>;
    return <span className="task-item__date">{task.date ? shortDate(task.date) : 'Sin fecha'}</span>;
  };
  return (
    <SectionBlock title="Próximas tareas">
      <div className="panel-card panel-card--flush">
        {!tasks.length ? <div className="dashboard-data-empty">No tienes cursos ni exámenes pendientes.</div> : (
          <ul className="task-list">
            {tasks.map(task => (
              <li key={task.id} className="task-item">
                <div className="task-item__text">
                  <span className="task-item__title">{task.title}</span>
                  <span className="task-item__subtitle">{task.subtitle}</span>
                </div>
                <div className="task-item__side">
                  {dateOf(task)}
                  {String(task.id).startsWith('exam-') ? <Link className="task-item__link" to="/employee/evaluaciones">Responder</Link> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionBlock>
  );
};

export default UpcomingTasks;
