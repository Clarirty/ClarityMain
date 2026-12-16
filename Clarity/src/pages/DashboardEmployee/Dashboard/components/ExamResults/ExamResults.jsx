import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Target } from 'lucide-react';
import TrendDelta from '../../../components/TrendDelta/TrendDelta';
import DiagnosticTrendChart from '@/features/diagnostics/DiagnosticTrendChart/DiagnosticTrendChart';
import './ExamResults.css';

const formatDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));
const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));

/** Una frase con lo que pasó desde el primer diagnóstico; con uno solo, que es el punto de partida. */
function summaryText({ history, initial, current, improvement }) {
  if (history.length === 1) return 'Este es tu punto de partida. Con tu próximo diagnóstico verás cómo avanzas.';
  if (improvement === null || improvement === undefined) return null;
  if (improvement === 0) return `Empezaste en ${initial}% y sigues en ${current}%.`;
  const points = `${Math.abs(improvement)} ${Math.abs(improvement) === 1 ? 'punto' : 'puntos'}`;
  return `Empezaste en ${initial}% y hoy estás en ${current}%: ${points} ${improvement > 0 ? 'más' : 'menos'} que al inicio.`;
}

/**
 * ExamResults — "Tu evolución": la línea con el resultado general de cada
 * examen diagnóstico, cómo va hoy frente al anterior, su competencia más
 * fuerte y la que más necesita reforzar. El detalle por competencia está en
 * Rendimiento. Si bajó, el cambio se ve en rojo (no como un logro).
 *
 * @param {Object} diagnosticExams - { initial, current, improvement, changeSincePrevious, completed, pending, history, best, worst, threshold }
 */
const ExamResults = ({ diagnosticExams }) => {
  const { current, changeSincePrevious, pending, history = [], best, worst, threshold = 70 } = diagnosticExams;
  // El momento se fija al abrir la pantalla: llamar a Date.now() en cada render no es puro.
  const [now] = useState(() => Date.now());
  const isLate = Boolean(pending?.dueAt) && Date.parse(pending.dueAt) < now;
  const points = history.map((entry, index) => ({ label: `Examen ${index + 1}`, primary: entry.overall, hint: entry.date ? shortDate(entry.date) : undefined }));
  const summary = history.length ? summaryText({ ...diagnosticExams, history }) : null;

  return (
    <div className="panel-card exam-results-container">
      <header className="exam-results__head">
        <div>
          <h3>Tu evolución</h3>
          <p>Tu resultado general en cada examen diagnóstico.</p>
        </div>
        {current !== null && current !== undefined && (
          <div className="exam-results__now">
            <span className="exam-results__now-label">Hoy</span>
            <strong>{current}%</strong>
            <TrendDelta change={changeSincePrevious} label="vs. el anterior" />
          </div>
        )}
      </header>

      {points.length
        ? <DiagnosticTrendChart points={points} primaryName="Tu resultado" threshold={threshold} height={210} />
        : <div className="dashboard-data-empty">Cuando completes tu primer examen diagnóstico verás aquí tu evolución.</div>}

      {summary && <p className="exam-results__summary">{summary}</p>}

      {(best || worst) && (
        <div className="exam-results__skills">
          {best && <div className="exam-results__skill exam-results__skill--best">
            <Award size={16} aria-hidden="true" />
            <span><small>Tu fortaleza</small><strong>{best.name}</strong></span>
            <b>{best.score}%</b>
          </div>}
          {worst && <div className="exam-results__skill exam-results__skill--focus">
            <Target size={16} aria-hidden="true" />
            <span><small>Para reforzar</small><strong>{worst.name}</strong></span>
            <b>{worst.score}%</b>
          </div>}
        </div>
      )}

      {pending && (
        <div className={`exam-pending${isLate ? ' exam-pending--late' : ''}`} role="status">
          <span>
            Tienes un examen diagnóstico pendiente
            {pending.dueAt ? <> · {isLate ? 'venció el' : 'vence el'} <strong>{formatDate(pending.dueAt)}</strong></> : ' · sin fecha límite'}
          </span>
          <Link to="/employee/evaluaciones">Responder</Link>
        </div>
      )}

      {history.length > 0 && <Link className="exam-results__more" to="/employee/rendimiento">Ver el detalle por competencia <ArrowRight size={15} aria-hidden="true" /></Link>}
    </div>
  );
};

export default ExamResults;
