import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button } from '@/components/ui';
import { SectionBlock } from '@/components/layout';
import './ExamResults.css';

const longDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));
const dayMonth = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long' }).format(new Date(value));

/** La competencia que más subió entre el examen anterior y el último. */
function biggestGain(skills = []) {
  return skills
    .filter(item => item.B !== null && item.B !== undefined && item.A > item.B)
    .map(item => ({ name: item.subject, points: item.A - item.B }))
    .sort((a, b) => b.points - a.points)[0] || null;
}

/**
 * ExamResults — "Último diagnóstico": fecha y resultado, cuántas competencias están en meta, dónde avanzó más y qué
 * reforzar primero. El detalle por competencia está en Rendimiento.
 *
 * @param {Object} diagnosticExams - { current, pending, history, worst, threshold }
 * @param {Array} skills - [{ subject, A, B }] último y anterior por competencia
 */
const ExamResults = ({ diagnosticExams, skills = [] }) => {
  const navigate = useNavigate();
  const { current, pending, history = [], worst, threshold = 70 } = diagnosticExams;
  // El momento se fija al abrir la pantalla: llamar a Date.now() en cada render no es puro.
  const [now] = useState(() => Date.now());
  const isLate = Boolean(pending?.dueAt) && Date.parse(pending.dueAt) < now;
  const last = history[history.length - 1];
  const onTarget = skills.filter(item => item.A >= threshold).length;
  const gain = biggestGain(skills);
  const reinforce = worst && worst.score < threshold ? worst.name : null;

  return (
    <SectionBlock title="Último diagnóstico">
      <div className="panel-card exam-summary">
        {history.length ? (
          <>
            <div className="exam-summary__head">
              <strong>{last?.date ? dayMonth(last.date) : 'Tu último examen'}</strong>
              {current !== null && current !== undefined && <Badge variant="info">{current} %</Badge>}
            </div>
            <dl className="exam-summary__list">
              {skills.length > 0 && <div><dt>En meta</dt><dd className="is-strong">{onTarget} de {skills.length} competencias</dd></div>}
              {gain && <div><dt>Mayor avance</dt><dd>{gain.name}, +{gain.points} pts</dd></div>}
              {worst && <div><dt>Por reforzar primero</dt><dd>{worst.name}</dd></div>}
            </dl>
            {reinforce && <Button variant="outline" className="exam-summary__action" onClick={() => navigate('/employee/cursos')}>Reforzar {reinforce}</Button>}
          </>
        ) : <div className="dashboard-data-empty">Cuando completes tu primer examen diagnóstico verás aquí tu resultado.</div>}

        {pending && (
          <div className={`exam-pending${isLate ? ' exam-pending--late' : ''}`} role="status">
            <span>
              Tienes un examen diagnóstico pendiente
              {pending.dueAt ? <> · {isLate ? 'venció el' : 'vence el'} <strong>{longDate(pending.dueAt)}</strong></> : ' · sin fecha límite'}
            </span>
            <Link to="/employee/evaluaciones">Responder</Link>
          </div>
        )}
      </div>
    </SectionBlock>
  );
};

export default ExamResults;
