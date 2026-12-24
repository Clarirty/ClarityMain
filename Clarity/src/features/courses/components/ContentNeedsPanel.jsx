import React from 'react';
import { Carousel } from '@/components/ui';
import './ContentNeedsPanel.css';

const SOURCE_LABELS = {
  diagnostic: 'Diagnósticos',
  company: 'Solicitud de empresa',
  assistant: 'Plan de estudio',
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * Cola de competencias que alguien necesita y ningún curso publicado cubre, al final del catálogo.
 * Cada tarjeta es una competencia (no una persona), en un carrusel horizontal para que 70 pendientes
 * no alarguen la página. Al publicar un curso que la cubra, el backend lo asigna a quienes lo necesitan.
 * El vencimiento lo define cada empresa: aquí no se muestra.
 */
export default function ContentNeedsPanel({ needs = [] }) {
  return (
    <section className="content-needs" aria-labelledby="content-needs-title">
      <header className="content-needs__heading">
        <h2 id="content-needs-title">{needs.length ? 'Competencias sin curso' : 'No falta ningún curso'}</h2>
        <p>{needs.length
          ? `${plural(needs.length, 'competencia', 'competencias')}. Al publicar un curso que la cubra, se asigna de inmediato.`
          : 'Todas las competencias pedidas ya tienen curso. Si aparece una nueva, te avisamos por correo.'}</p>
      </header>

      {needs.length > 0 && (
        <Carousel label="Competencias sin curso" itemWidth={280} className="content-needs__carousel">
          {needs.map(need => (
            <article className="content-needs__item" key={need.skill_id}>
              <div className="content-needs__sources">
                {need.sources.map(source => <span key={source}>{SOURCE_LABELS[source] || 'Asignación'}</span>)}
              </div>
              <h3>{need.skill_name}</h3>
              <p>{plural(need.people, 'persona', 'personas')} · {plural(need.companies.length, 'empresa', 'empresas')}</p>
            </article>
          ))}
        </Carousel>
      )}
    </section>
  );
}
