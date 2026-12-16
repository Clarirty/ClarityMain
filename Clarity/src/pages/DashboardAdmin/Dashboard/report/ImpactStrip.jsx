import React from 'react';
import { Award, CheckCircle2, ShieldCheck, TrendingUp } from 'lucide-react';
import Delta from './Delta';

const people = count => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** Una línea: con cuántas personas se calcula y cuánto sacan quienes no han completado cursos. */
function courseComparisonText(withCourse, withoutCourse) {
  if (withCourse.count === 0) return 'Nadie ha completado cursos aún.';
  return withoutCourse.average === null ? `${people(withCourse.count)} con cursos` : `Sin cursos: ${withoutCourse.average}%`;
}

/**
 * ImpactStrip — resume el impacto real de Clarity en los trabajadores:
 * tasa de mejora entre diagnósticos, brechas cerradas, comparación con/sin
 * cursos completados y cobertura diagnóstica del equipo.
 */
export default function ImpactStrip({ report }) {
  const { summary, impact } = report;
  if (!impact) return null;

  const repeaters = summary.average.repeaters || 0;
  const improveRate = repeaters > 0 ? Math.round((summary.improved / repeaters) * 100) : null;
  const withCourse = impact.withCompletedCourse;
  const withoutCourse = impact.withoutCompletedCourse;
  const hasComparison = withCourse.average !== null && withoutCourse.average !== null;
  const courseDiff = hasComparison ? withCourse.average - withoutCourse.average : null;

  return (
    <section className="mr-impact-strip" aria-label="Impacto de la plataforma en los trabajadores">
      <article className="mr-impact-card" title="Porcentaje de personas con dos o más diagnósticos que subieron su resultado.">
        <div className="mr-impact-card__head">
          <span>Tasa de mejora</span>
          <TrendingUp size={15} aria-hidden="true" />
        </div>
        <div className="mr-impact-card__value">
          <strong>{improveRate === null ? '—' : `${improveRate}%`}</strong>
          {repeaters > 0 && <Delta change={summary.average.change} label="cambio promedio" />}
        </div>
        <p>
          {repeaters > 0 ? `${summary.improved} de ${repeaters} subieron` : 'Falta un 2.º diagnóstico'}
        </p>
      </article>

      <article className="mr-impact-card" title="Último diagnóstico de quienes completaron al menos un curso, frente a quienes no han completado ninguno.">
        <div className="mr-impact-card__head">
          <span>Con cursos vs. sin cursos</span>
          <Award size={15} aria-hidden="true" />
        </div>
        <div className="mr-impact-card__value">
          <strong>{withCourse.average === null ? '—' : `${withCourse.average}%`}</strong>
          {courseDiff !== null && (
            <Delta change={courseDiff} label="vs. sin cursos" />
          )}
        </div>
        <p>{courseComparisonText(withCourse, withoutCourse)}</p>
      </article>

      <article className="mr-impact-card" title="Competencias que llegaron a la meta al repetir el diagnóstico.">
        <div className="mr-impact-card__head">
          <span>Brechas cerradas</span>
          <CheckCircle2 size={15} aria-hidden="true" />
        </div>
        <div className="mr-impact-card__value">
          <strong>{impact.gapsClosed}</strong>
        </div>
        <p>
          {repeaters > 0 ? 'Llegaron a la meta' : 'Falta un 2.º diagnóstico'}
        </p>
      </article>

      <article className="mr-impact-card" title="Personas que ya respondieron su diagnóstico.">
        <div className="mr-impact-card__head">
          <span>Cobertura diagnóstica</span>
          <ShieldCheck size={15} aria-hidden="true" />
        </div>
        <div className="mr-impact-card__value">
          <strong>{summary.coverage === null ? '—' : `${summary.coverage}%`}</strong>
        </div>
        <p>{summary.assessed} de {summary.people} evaluados</p>
      </article>
    </section>
  );
}
