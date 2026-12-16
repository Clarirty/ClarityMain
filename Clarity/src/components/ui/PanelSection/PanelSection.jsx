import React from "react";
import "./PanelSection.css";

/**
 * PanelSection — bloque de contenido dentro de un panel deslizante
 * (SlideOver), separado del siguiente por una línea fina en vez de por una
 * <Card> propia (borde + sombra + esquinas redondeadas apiladas dentro de
 * otra superficie que ya tiene las suyas — se veía como una torre de cajas).
 * Mismo espíritu que los paneles de ajustes de Linear/Notion: secciones de
 * una lista, no tarjetas sueltas.
 *
 * @param {React.ReactNode} [title]
 * @param {React.ReactNode} [actions] - botones a la derecha del título
 */
const PanelSection = ({ title, actions, children, className = "" }) => (
  <section className={["panel-section", className].filter(Boolean).join(" ")}>
    {(title || actions) && (
      <div className="panel-section__header">
        {title && <h4 className="panel-section__title">{title}</h4>}
        {actions && <div className="panel-section__actions">{actions}</div>}
      </div>
    )}
    {children}
  </section>
);

export default PanelSection;
