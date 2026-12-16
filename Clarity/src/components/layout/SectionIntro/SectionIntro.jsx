import React from "react";
import Eyebrow from "../../ui/Eyebrow/Eyebrow";
import "./SectionIntro.css";

/**
 * SectionIntro — encabezado de una sección de página: rótulo, título y bajada.
 * Distinto de `SectionHeader`, que es el encabezado (h1) de las pantallas del panel.
 *
 * @param {string} [eyebrow]   - rótulo corto sobre el título
 * @param {node}   title
 * @param {node}   [description]
 * @param {node}   [aside]     - texto o acción a la derecha del título (pasa debajo en pantallas chicas)
 * @param {string} [titleId]   - id del título, para `aria-labelledby` de la sección
 * @param {"h1"|"h2"} [as="h2"]
 */
const SectionIntro = ({ eyebrow, title, description, aside, titleId, as: Heading = "h2", className = "" }) => (
  <div className={["section-intro", aside && "section-intro--split", className].filter(Boolean).join(" ")}>
    <div className="section-intro__main">
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <Heading id={titleId} className="section-intro__title">{title}</Heading>
      {description && <p className="section-intro__description">{description}</p>}
    </div>
    {aside && <div className="section-intro__aside">{aside}</div>}
  </div>
);

export default SectionIntro;
