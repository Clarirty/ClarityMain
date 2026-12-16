import React from "react";
import "./FeatureCard.css";

/**
 * FeatureCard — tarjeta informativa: icono opcional, dato corto, título y texto.
 * Sirve para pasos de un proceso, beneficios, roles o preguntas frecuentes.
 *
 * @param {node}   [icon]  - icono (lucide) que se muestra en una baldosa de color
 * @param {string} [meta]  - dato corto sobre el título, p. ej. "Paso 1"
 * @param {"default"|"accent"|"inverse"} [tone="default"]
 * @param {"h3"|"h4"} [as="h3"]
 */
const FeatureCard = ({ icon, meta, title, children, tone = "default", as: Heading = "h3", className = "" }) => (
  <article className={["feature-card", `feature-card--${tone}`, className].filter(Boolean).join(" ")}>
    {icon && <span className="feature-card__icon" aria-hidden="true">{icon}</span>}
    {meta && <p className="feature-card__meta">{meta}</p>}
    <Heading className="feature-card__title">{title}</Heading>
    {children && <div className="feature-card__body">{children}</div>}
  </article>
);

export default FeatureCard;
