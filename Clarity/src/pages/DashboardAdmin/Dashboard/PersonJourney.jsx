import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpenCheck, ClipboardCheck, Target } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import { Button } from '@/components/ui';
import './PersonJourney.css';

const shortDate = value => (value ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : '');
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const LIST_LIMIT = 5;

const COURSE_STATUS = {
  completed: { label: 'Completado', tone: 'good' },
  in_progress: { label: 'En curso', tone: 'neutral' },
};
const courseStatus = course => (course.overdue ? { label: 'Vencido', tone: 'bad' } : COURSE_STATUS[course.status] || { label: 'Pendiente', tone: 'neutral' });

/** Cambio en puntos con su color: subir es bueno. */
function Change({ value }) {
  if (value === null || value === undefined) return null;
  const tone = value > 0 ? 'good' : value < 0 ? 'bad' : 'neutral';
  return <span className={`person-journey__change is-${tone}`}>{value === 0 ? 'Sin cambio' : `${value > 0 ? '+' : '−'}${Math.abs(value)} pts`}</span>;
}

/** ¿Lo que practicó se ve en sus diagnósticos? La lectura de cada competencia, en palabras. */
function reading(item) {
  if (item.verdict === 'not-measured') return { label: 'Sus diagnósticos no la miden', tone: 'neutral' };
  if (item.verdict === 'one-measurement') return { label: item.worked ? 'Falta otro diagnóstico para ver el efecto' : 'Medida una sola vez', tone: 'neutral' };
  if (!item.workedBetween) return { label: item.worked ? 'Lo practicó fuera de este periodo' : 'Sin práctica entre diagnósticos', tone: 'neutral' };
  if (item.verdict === 'improved') return { label: 'Sí: mejoró tras practicar', tone: 'good' };
  if (item.verdict === 'declined') return { label: 'No: bajó pese a practicar', tone: 'bad' };
  return { label: 'Practicó, pero sigue igual', tone: 'neutral' };
}

function summaryText({ summary, diagnostics }) {
  if (summary.measuredWorked > 0) {
    return `Mejoró en ${summary.improvedWorked} de ${plural(summary.measuredWorked, 'competencia', 'competencias')} que practicó entre su primer y su último diagnóstico${summary.declinedWorked ? `; en ${summary.declinedWorked} bajó` : ''}.`;
  }
  if (summary.worked > 0) {
    return diagnostics.count < 2
      ? `Ya practicó ${plural(summary.worked, 'competencia', 'competencias')}. Con su próximo diagnóstico verás si se refleja.`
      : `Practicó ${plural(summary.worked, 'competencia', 'competencias')}, pero no entre sus dos diagnósticos: su próximo diagnóstico mostrará si se refleja.`;
  }
  return 'Aún no completó cursos ni desafíos de las competencias que miden sus diagnósticos.';
}

/**
 * Antes y después de una persona: primero su actividad (cursos y desafíos), luego sus diagnósticos y, por
 * competencia, si lo que practicó se ve en sus resultados.
 */
export default function PersonJourney({ personId }) {
  const [state, setState] = useState({ id: null, journey: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/learning-insights/people/${personId}/journey`, { signal: controller.signal })
      .then(journey => setState({ id: personId, journey, error: null }))
      .catch(error => { if (error.name !== 'AbortError') setState({ id: personId, journey: null, error }); });
    return () => controller.abort();
  }, [personId, attempt]);

  const current = state.id === personId ? state : { journey: null, error: null };

  return (
    <section className="admin-dashboard__panel person-journey" aria-label="Antes y después" aria-busy={!current.journey && !current.error}>
      <header className="admin-dashboard__panel-head">
        <div>
          <p className="admin-dashboard__eyebrow">Antes y después</p>
          <h2>{current.journey ? `¿Se refleja lo que practica ${current.journey.person.name}?` : '¿Se refleja lo que practica?'}</h2>
          <p>Primero lo que hizo en cursos y desafíos; luego, si eso se ve en sus diagnósticos, competencia por competencia.</p>
        </div>
      </header>
      {current.error ? (
        <p className="person-journey__error" role="alert"><AlertCircle size={16} aria-hidden="true" />No pudimos cargar su antes y después: {current.error.message} <Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>Reintentar</Button></p>
      ) : !current.journey ? (
        <p className="person-journey__loading">Cargando su actividad y sus diagnósticos…</p>
      ) : <JourneyBody journey={current.journey} />}
    </section>
  );
}

function JourneyBody({ journey }) {
  const { courses, challenges } = journey.activity;
  const { diagnostics } = journey;
  return (
    <>
      <ol className="person-journey__steps">
        <li className="person-journey__step">
          <h3><BookOpenCheck size={16} aria-hidden="true" />Cursos</h3>
          {courses.total ? (
            <>
              <p className="person-journey__big">{courses.completed}<small> de {courses.total} completados</small></p>
              <p className="person-journey__note">{plural(courses.inProgress, 'en curso', 'en curso')}{courses.overdue ? ` · ${plural(courses.overdue, 'vencido', 'vencidos')}` : ''}</p>
              <ul className="person-journey__items">
                {courses.items.slice(0, LIST_LIMIT).map(course => {
                  const status = courseStatus(course);
                  return <li key={course.id}><span>{course.title}</span><b className={`is-${status.tone}`}>{status.label}</b></li>;
                })}
              </ul>
              {courses.items.length > LIST_LIMIT && <p className="person-journey__note">Y {courses.items.length - LIST_LIMIT} más.</p>}
            </>
          ) : <p className="person-journey__note">Aún no tiene cursos asignados ni inscritos.</p>}
        </li>
        <li className="person-journey__step">
          <h3><Target size={16} aria-hidden="true" />Desafíos</h3>
          {challenges.assigned || challenges.started ? (
            <>
              <p className="person-journey__big">{challenges.completed}<small> terminados{challenges.assigned ? ` de ${challenges.assigned} asignados` : ''}</small></p>
              <p className="person-journey__note">{plural(challenges.started, 'empezado', 'empezados')}</p>
              {challenges.averageFirst !== null && challenges.averageBest !== null && (
                <p className="person-journey__scores">Primer intento {challenges.averageFirst}% <ArrowRight size={14} aria-label="a" /> mejor intento {challenges.averageBest}%</p>
              )}
            </>
          ) : <p className="person-journey__note">Aún no tiene desafíos.</p>}
        </li>
        <li className="person-journey__step">
          <h3><ClipboardCheck size={16} aria-hidden="true" />Diagnósticos</h3>
          {diagnostics.count === 0 ? <p className="person-journey__note">Aún no completa su diagnóstico.</p>
            : diagnostics.latest ? (
              <>
                <p className="person-journey__big">{diagnostics.first.overall ?? '—'}% <ArrowRight size={18} aria-label="a" /> {diagnostics.latest.overall ?? '—'}%</p>
                <p className="person-journey__note">{shortDate(diagnostics.first.date)} → {shortDate(diagnostics.latest.date)} · {plural(diagnostics.count, 'diagnóstico', 'diagnósticos')}</p>
                <Change value={diagnostics.change} />
              </>
            ) : (
              <>
                <p className="person-journey__big">{diagnostics.first.overall ?? '—'}%</p>
                <p className="person-journey__note">Un solo diagnóstico ({shortDate(diagnostics.first.date)}): con el siguiente verás el después.</p>
              </>
            )}
        </li>
      </ol>

      <p className="person-journey__summary" aria-live="polite">{summaryText(journey)}</p>

      {journey.competencies.length > 0 && (
        <div className="person-journey__table" role="table" aria-label="Antes y después por competencia">
          <div className="person-journey__row person-journey__row--head" role="row">
            <span role="columnheader">Competencia</span>
            <span role="columnheader">Antes</span>
            <span role="columnheader">Después</span>
            <span role="columnheader">Lo que practicó</span>
            <span role="columnheader">¿Se refleja?</span>
          </div>
          {journey.competencies.map(item => {
            const read = reading(item);
            const practice = [...item.courses.map(title => ({ kind: 'Curso', title })), ...item.challenges.map(title => ({ kind: 'Desafío', title }))];
            return (
              <div className="person-journey__row" role="row" key={item.id}>
                <span role="cell" className="person-journey__skill"><strong>{item.name}</strong><small>{item.area}</small></span>
                <span role="cell" data-label="Antes" className={item.before !== null && item.before < journey.threshold ? 'is-gap' : ''}>{item.before === null ? '—' : `${item.before}%`}</span>
                <span role="cell" data-label="Después" className={item.after !== null && item.after < journey.threshold ? 'is-gap' : ''}>{item.after === null ? '—' : `${item.after}%`}<Change value={item.change} /></span>
                <span role="cell" data-label="Lo que practicó" className="person-journey__practice">
                  {practice.length ? practice.map(entry => <span key={`${entry.kind}:${entry.title}`}><small>{entry.kind}</small>{entry.title}</span>) : <small>Nada todavía</small>}
                </span>
                <span role="cell" data-label="¿Se refleja?"><b className={`person-journey__reading is-${read.tone}`}>{read.label}</b></span>
              </div>
            );
          })}
        </div>
      )}
      <p className="person-journey__foot">Cuenta como práctica un curso completado o un desafío terminado de esa competencia. El cambio se lee como efecto solo si practicó entre los dos diagnósticos. Meta de referencia: {journey.threshold}%.</p>
    </>
  );
}
