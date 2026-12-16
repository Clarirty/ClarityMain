import React from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { Carousel } from '@/components/ui';
import './ContentNeedsPanel.css';

const SOURCE_LABELS = {
  diagnostic: 'Examen diagnóstico',
  company: 'Solicitud de la empresa',
  assistant: 'Plan de estudio de una persona',
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * Cola de competencias que alguien necesita y ningún curso publicado cubre.
 * Cada tarjeta es una competencia (no una persona), en un carrusel horizontal
 * para que 70 pendientes no alarguen la página. Al publicar un curso que la
 * cubra, el backend lo asigna a quienes lo necesitan. El vencimiento lo define
 * cada empresa: aquí no se muestra.
 */
export default function ContentNeedsPanel({ needs }) {
  return (
    <section className="content-needs" aria-label="Necesidades de contenido pendientes">
      <div className="content-needs__heading">
        <span className="content-needs__icon">{needs.length ? <BellRing size={16} /> : <CheckCircle2 size={16} />}</span>
        <h2>{needs.length ? 'Competencias sin curso' : 'No falta ningún curso'}</h2>
        {needs.length > 0 && <strong aria-label={plural(needs.length, 'competencia pendiente', 'competencias pendientes')}>{needs.length}</strong>}
        <p>{needs.length
          ? 'Las pidieron diagnósticos, empresas o los planes de estudio de las personas. Al publicar un curso que la cubra, se asigna de inmediato.'
          : 'Todas las competencias pedidas ya tienen curso. Si aparece una nueva, te avisamos por correo.'}</p>
      </div>

      {needs.length > 0 && (
        <Carousel label="Competencias sin curso" itemWidth={220} className="content-needs__carousel">
          {needs.map(need => (
            <article className="content-needs__item" key={need.skill_id} title={need.sources.map(source => SOURCE_LABELS[source] || 'Asignación').join(' · ')}>
              <b>{need.skill_name}</b>
              <span>{plural(need.companies.length, 'empresa', 'empresas')} · {plural(need.people, 'persona', 'personas')}</span>
              <div className="content-needs__sources">{need.sources.map(source => <em key={source}>{SOURCE_LABELS[source] || 'Asignación'}</em>)}</div>
            </article>
          ))}
        </Carousel>
      )}
    </section>
  );
}
