import React from 'react';
import Delta from './Delta';

const people = count => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** Con cuántas personas se compara y cuánto sacan quienes no han completado cursos. */
function courseComparisonText(withCourse, withoutCourse) {
  if (withCourse.count === 0) return 'Nadie ha completado cursos aún.';
  return withoutCourse.average === null ? `${people(withCourse.count)} con cursos` : `${withCourse.count} con cursos frente a ${withoutCourse.count} sin ellos`;
}

/**
 * Impacto desde el diagnóstico anterior: cuántos subieron, la diferencia con y
 * sin cursos, las metas alcanzadas y cuántos ya respondieron.
 */
export default function ImpactStrip({ report }) {
  const { summary, impact } = report;
  if (!impact) return null;

  const threshold = report.threshold || 70;
  const repeaters = summary.average.repeaters || 0;
  const improveRate = repeaters > 0 ? Math.round((summary.improved / repeaters) * 100) : null;
  const withCourse = impact.withCompletedCourse;
  const withoutCourse = impact.withoutCompletedCourse;
  const courseDiff = withCourse.average !== null && withoutCourse.average !== null ? withCourse.average - withoutCourse.average : null;
  const scores = (report.people || []).flatMap(person => (person.skillDetails || []).map(skill => skill.score)).filter(Number.isFinite);
  const reached = scores.length ? Math.round((scores.filter(score => score >= threshold).length / scores.length) * 100) : null;
  const pending = summary.people - summary.assessed;

  return (
    <section className="mr-section" aria-labelledby="mr-impact-title">
      <header className="mr-section__head"><h3 id="mr-impact-title">Impacto desde el diagnóstico anterior</h3></header>
      <dl className="mr-impact">
        <div>
          <dt>Personas que subieron</dt>
          <dd><strong>{improveRate === null ? '—' : `${improveRate}%`}</strong>
            {repeaters > 0 && <Delta change={summary.average.change} label="en promedio" />}
            <small>{repeaters > 0 ? `${summary.improved} de ${repeaters} que repitieron` : 'Falta un 2.º diagnóstico'}</small></dd>
        </div>
        <div>
          <dt>Diferencia con cursos</dt>
          <dd><strong>{courseDiff === null ? '—' : `${courseDiff > 0 ? '+' : courseDiff < 0 ? '−' : ''}${Math.abs(courseDiff)} pts`}</strong>
            <small>{courseComparisonText(withCourse, withoutCourse)}</small></dd>
        </div>
        <div>
          <dt>Metas alcanzadas</dt>
          <dd><strong>{reached === null ? '—' : `${reached}%`}</strong>
            <small>de las competencias evaluadas{impact.gapsClosed > 0 ? ` · ${impact.gapsClosed} ${impact.gapsClosed === 1 ? 'brecha cerrada' : 'brechas cerradas'}` : ''}</small></dd>
        </div>
        <div>
          <dt>Ya respondieron</dt>
          <dd><strong>{summary.assessed} de {summary.people}</strong>
            <small>{pending > 0 ? `faltan ${pending}` : 'no falta nadie'}</small></dd>
        </div>
      </dl>
    </section>
  );
}
