import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Subcategorías de un área, una a la vez y de la más baja a la más alta: con las flechas se recorren y en cada
 * una se ve su habilidad con menor desempeño. Las que no tienen habilidades calificadas van al final como "Sin evaluar".
 */
function SubcategoryPager({ subcategories, threshold, areaName }) {
  const [index, setIndex] = useState(0);
  const total = subcategories.length;
  const group = subcategories[Math.min(index, total - 1)];
  const skill = group.skills[0];
  const go = step => setIndex(current => (current + step + total) % total);
  return <section className="admin-dashboard__subcategory" aria-roledescription="carrusel" aria-label={`Subcategorías de ${areaName}`}>
    <header>
      <h3>Subcategoría · {group.name}</h3>
      {total > 1 && <span className="admin-dashboard__subcategory-count" aria-live="polite">{index + 1} de {total}</span>}
    </header>
    <div className="admin-dashboard__subcategory-row">
      {total > 1 && <button type="button" className="admin-dashboard__subcategory-arrow" onClick={() => go(-1)} aria-label="Subcategoría anterior"><ChevronLeft size={16} /></button>}
      {skill
        ? <div className="admin-dashboard__subcategory-skill" key={group.name}>
          <span>{skill.name}<small>Habilidad con menor desempeño</small></span>
          <strong className={skill.score < threshold ? 'is-gap' : ''}>{skill.score}%</strong>
        </div>
        : <div className="admin-dashboard__subcategory-skill is-unevaluated" key={group.name}>
          <span>Sin evaluar<small>Aún no hay habilidades calificadas en esta subcategoría</small></span>
        </div>}
      {total > 1 && <button type="button" className="admin-dashboard__subcategory-arrow" onClick={() => go(1)} aria-label="Subcategoría siguiente"><ChevronRight size={16} /></button>}
    </div>
  </section>;
}

export default function AreaPriorityAccordion({ areas, person, threshold, onOpenArea }) {
  return <ol className="admin-dashboard__priority-list">
    {areas.map((area, index) => <li key={area.id}>
      <details className="admin-dashboard__priority-item" name="admin-priority-areas">
        <summary>
          <span className="admin-dashboard__rank">{index + 1}.</span>
          <span className="admin-dashboard__priority-main"><strong>{area.name}</strong><small>{person ? 'Ver el punto más débil' : `${area.peopleBelow} ${area.peopleBelow === 1 ? 'persona bajo' : 'personas bajo'} la meta`}</small></span>
          <b className={area.score < threshold ? 'is-gap' : ''}>{area.score}%<small> de {threshold}%</small></b>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="admin-dashboard__priority-detail">
          {area.subcategories.length
            ? <SubcategoryPager key={person?.id || 'team'} subcategories={area.subcategories} threshold={threshold} areaName={area.name} />
            : <p>Esta área aún no tiene habilidades evaluadas.</p>}
          {onOpenArea && <button type="button" className="admin-dashboard__open-area" onClick={() => onOpenArea(area.name)}>Ver área</button>}
        </div>
      </details>
    </li>)}
  </ol>;
}
