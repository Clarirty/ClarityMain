import React from "react";
import "./SectionHeader.css";

/**
 * Componente SectionHeader para estandarizar los encabezados de página
 *
 * @param {string} badge    - Texto del eyebrow sobre el título (categoría, no estado)
 * @param {string} title    - Título principal
 * @param {string} subtitle - Subtítulo descriptivo
 * @param {node} actions    - Elementos de acción (botones, etc.) a la derecha
 * @param {node} children   - Contenido adicional para el área de acciones
 */
const SectionHeader = ({ badge, title, subtitle, actions, children, className = "" }) => {
  return (
    <div className={`section-header ${className}`}>
      <div className="section-header__left">
        {/* Antes era un <Badge> (cápsula rellena). Es una categoría, no un
            estado — no necesita punto ni fondo, solo texto de acento. */}
        {badge && <span className="section-header__badge">{badge}</span>}
        <h1 className="section-header__title">{title}</h1>
        {subtitle && <p className="section-header__subtitle">{subtitle}</p>}
      </div>
      <div className="section-header__right">
        {actions}
        {children}
      </div>
    </div>
  );
};

export default SectionHeader;
