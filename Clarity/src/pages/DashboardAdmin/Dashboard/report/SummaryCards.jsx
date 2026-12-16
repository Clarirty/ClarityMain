import React from 'react';
import Delta from './Delta';
import { THRESHOLD, statusOf, toneOf } from './bands';

/** Mini línea del promedio del equipo en cada diagnóstico (1.º, 2.º, 3.º…). */
function Sparkline({ trend }) {
  const width = 260;
  const height = 74;
  const padX = 22;
  const top = 16;
  const bottom = 18;
  const x = index => padX + (trend.length === 1 ? (width - 2 * padX) / 2 : (index * (width - 2 * padX)) / (trend.length - 1));
  // La escala se ajusta a los valores (con la meta incluida) para que una subida o bajada pequeña se note.
  const values = trend.map(point => point.average);
  const low = Math.max(0, Math.min(...values, THRESHOLD) - 12);
  const high = Math.min(100, Math.max(...values, THRESHOLD) + 12);
  const y = value => top + ((high - value) / (high - low)) * (height - top - bottom);
  const points = trend.map((point, index) => `${x(index)},${y(point.average)}`).join(' ');
  return (
    <svg className="mr-spark" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Promedio del equipo en cada diagnóstico: ${trend.map(point => `${point.average}%`).join(', ')}`}>
      <line x1={padX - 10} x2={width - padX + 10} y1={y(THRESHOLD)} y2={y(THRESHOLD)} className="mr-spark__goal" />
      <polyline points={points} className="mr-spark__line" />
      {trend.map((point, index) => (
        <g key={point.round}>
          <circle cx={x(index)} cy={y(point.average)} r="4.5" className="mr-spark__dot" />
          <text x={x(index)} y={y(point.average) - 9} textAnchor="middle" className="mr-spark__value">{point.average}%</text>
          <text x={x(index)} y={height - 4} textAnchor="middle" className="mr-spark__label">{point.round}.º</text>
          <title>{`Diagnóstico ${point.round}: ${point.average}% (${point.people} ${point.people === 1 ? 'persona' : 'personas'})`}</title>
        </g>
      ))}
    </svg>
  );
}

/**
 * Tres tarjetas que responden de un vistazo: ¿cómo va el equipo?, ¿cuántas
 * personas están en meta? y ¿cómo avanza la formación?
 */
export default function SummaryCards({ report }) {
  const { summary, trend, levels, courses } = report;
  const average = summary.average.current;
  const hasAverage = average !== null && average !== undefined;
  const status = hasAverage ? statusOf(average) : { key: 'none', label: 'Sin datos' };
  const count = key => levels.find(level => level.key === key)?.count || 0;
  const meeting = count('excellent') + count('good');
  const segments = [
    { key: 'good', label: 'En meta', value: meeting },
    { key: 'mid', label: 'Por mejorar', value: count('developing') },
    { key: 'low', label: 'Requieren atención', value: count('critical') },
    { key: 'none', label: 'Sin diagnóstico', value: count('none') },
  ];
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const hasMoves = summary.improved + summary.declined > 0;

  return (
    <div className="mr-hero-row">
      <article className="mr-hero">
        <header><span>Resultado del equipo</span><em className={`mr-chip mr-chip--${status.key}`}>{status.label}</em></header>
        <div className="mr-hero__value">
          <strong>{hasAverage ? `${average}%` : '—'}</strong>
          {summary.average.repeaters > 0 && <Delta change={summary.average.change} label="vs. diagnóstico anterior" />}
        </div>
        <div className="mr-meter" role="img" aria-label={hasAverage ? `Resultado ${average}%, meta ${THRESHOLD}%` : `Sin diagnósticos, meta ${THRESHOLD}%`}>
          <span className={`mr-meter__fill mr-tone--${hasAverage ? toneOf(average) : 'none'}`} style={{ width: `${hasAverage ? average : 0}%` }} />
          <span className="mr-meter__goal" style={{ left: `${THRESHOLD}%` }}><i>Meta {THRESHOLD}%</i></span>
        </div>
        {trend.length > 1
          ? <Sparkline trend={trend} />
          : <p className="mr-hero__hint">Con el 2.º diagnóstico verás la tendencia.</p>}
      </article>

      <article className="mr-hero">
        <header><span>Personas</span></header>
        <div className="mr-hero__value">
          <strong>{meeting}<em> de {summary.people}</em></strong>
          <span className="mr-hero__caption">cumplen la meta</span>
        </div>
        <div className="mr-split" role="img" aria-label={segments.map(segment => `${segment.label}: ${segment.value}`).join(', ')}>
          {segments.filter(segment => segment.value).map(segment => <span key={segment.key} className={`mr-tone--${segment.key}`} style={{ flexGrow: segment.value }} title={`${segment.label}: ${segment.value}`} />)}
        </div>
        <ul className="mr-split__legend">
          {segments.map(segment => (
            <li key={segment.key} className={segment.value ? undefined : 'is-zero'}><i className={`mr-tone--${segment.key}`} />{segment.label}<b>{segment.value}</b></li>
          ))}
        </ul>
        {total > 0 && hasMoves && (
          <p className="mr-hero__moves"><span className="is-good">▲ {summary.improved} {summary.improved === 1 ? 'mejoró' : 'mejoraron'}</span><span className="is-bad">▼ {summary.declined} {summary.declined === 1 ? 'empeoró' : 'empeoraron'}</span></p>
        )}
      </article>

      <article className="mr-hero">
        <header><span>Formación</span></header>
        {courses.completionRate === null ? (
          <p className="mr-hero__hint">Aún no hay cursos inscritos.</p>
        ) : (
          <>
            <div className="mr-hero__value">
              <strong>{courses.completionRate}%</strong>
              <span className="mr-hero__caption">de los cursos completados</span>
            </div>
            <div className="mr-meter mr-meter--plain" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={courses.completionRate} aria-label="Cursos completados">
              <span className="mr-meter__fill mr-tone--good" style={{ width: `${courses.completionRate}%` }} />
            </div>
          </>
        )}
        <div className="mr-numbers">
          <div><strong>{courses.active}</strong><span>En curso</span></div>
          <div><strong>{courses.completed}</strong><span>Completados</span></div>
          <div><strong className={courses.overdue ? 'is-bad' : undefined}>{courses.overdue}</strong><span>Vencidos</span></div>
        </div>
      </article>
    </div>
  );
}
