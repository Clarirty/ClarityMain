import React from 'react';
import StatusBadge from './StatusBadge';
import { statusBuckets, teamAverage } from './metrics';

const ARC = 'M 14 92 A 78 78 0 0 1 170 92';

/** Medio círculo del promedio con una marca en la meta. */
function Gauge({ value, threshold }) {
  const angle = Math.PI * (1 - threshold / 100);
  const point = radius => [92 + radius * Math.cos(angle), 92 - radius * Math.sin(angle)];
  const [x1, y1] = point(68);
  const [x2, y2] = point(90);
  return <svg className="mr-gauge" viewBox="0 0 184 100" role="img" aria-label={value === null ? `Sin diagnósticos, meta ${threshold}%` : `Promedio ${value}%, meta ${threshold}%`}>
    <path d={ARC} className="mr-gauge__track" />
    {value > 0 && <path d={ARC} className="mr-gauge__fill" pathLength="100" strokeDasharray={`${value} 100`} />}
    <line x1={x1} y1={y1} x2={x2} y2={y2} className="mr-gauge__goal" />
  </svg>;
}

/** Mini línea del promedio del equipo en cada diagnóstico (1.º, 2.º, 3.º…). */
function Sparkline({ trend }) {
  const values = trend.map(point => point.average);
  const low = Math.min(...values) - 5;
  const span = Math.max(...values) + 5 - low;
  const x = index => 6 + (index * 148) / (trend.length - 1);
  const y = value => 28 - ((value - low) / span) * 24;
  return <figure className="mr-spark">
    <svg viewBox="0 0 160 32" role="img" aria-label={`Promedio del equipo en cada diagnóstico: ${values.map(value => `${value}%`).join(', ')}`}>
      <polyline points={trend.map((point, index) => `${x(index)},${y(point.average)}`).join(' ')} />
      <circle cx={x(trend.length - 1)} cy={y(values.at(-1))} r="3" />
    </svg>
    <figcaption>{trend.map(point => `${point.round}.º: ${point.average}%`).join(' · ')}</figcaption>
  </figure>;
}

/**
 * Tres tarjetas que responden de un vistazo: ¿cómo va el equipo?, ¿cómo están
 * las personas? y ¿cómo avanza la formación?
 */
export default function SummaryCards({ report }) {
  const { trend = [], courses = {} } = report;
  const threshold = report.threshold || 70;
  const average = teamAverage(report);
  const buckets = statusBuckets(report);
  const parts = [
    { key: 'goal', label: 'En meta' },
    { key: 'improve', label: 'Por mejorar' },
    { key: 'attention', label: 'Requiere atención' },
    { key: 'none', label: 'Sin diagnóstico' },
  ];
  const rate = courses.completionRate;

  return (
    <div className="mr-hero-row">
      <article className="mr-hero">
        <header>Promedio del equipo</header>
        <div className="mr-hero__gauge">
          <Gauge value={average} threshold={threshold} />
          <strong>{average === null ? '—' : `${average}%`}</strong>
          <small>meta {threshold}%</small>
        </div>
        {trend.length > 1 ? <Sparkline trend={trend} /> : <p className="mr-hero__hint">Con el 2.º diagnóstico verás la tendencia.</p>}
      </article>

      <article className="mr-hero">
        <header>Estado de las personas</header>
        <strong className="mr-hero__big">{buckets.total}</strong>
        <div className="mr-split" aria-hidden="true">
          {parts.filter(part => buckets[part.key] > 0).map(part => <span key={part.key} className={`is-${part.key}`} style={{ flexGrow: buckets[part.key] }} />)}
        </div>
        <ul className="mr-rows">
          {parts.map(part => <li key={part.key}><StatusBadge status={part.key} label={part.label} /><b>{buckets[part.key]}</b></li>)}
        </ul>
      </article>

      <article className="mr-hero">
        <header>Cursos</header>
        {rate === null || rate === undefined ? <p className="mr-hero__hint">Aún no hay cursos inscritos.</p> : <>
          <strong className="mr-hero__big">{rate}%</strong>
          <small>de finalización</small>
          <div className="mr-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate} aria-label="Cursos completados"><span style={{ width: `${rate}%` }} /></div>
        </>}
        <ul className="mr-rows">
          <li><span>En curso</span><b>{courses.active ?? 0}</b></li>
          <li><span>Completados</span><b>{courses.completed ?? 0}</b></li>
          <li><span>Vencidos</span><b>{courses.overdue ?? 0}</b></li>
        </ul>
      </article>
    </div>
  );
}
