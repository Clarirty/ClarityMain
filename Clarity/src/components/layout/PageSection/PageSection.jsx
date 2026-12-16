import React from "react";
import "./PageSection.css";

/**
 * PageSection — franja de página a todo el ancho con el contenido centrado.
 * Pensada para páginas públicas (landing, páginas informativas).
 *
 * @param {"default"|"muted"|"inverse"} [tone="default"] - blanco, azul pálido de página u oscuro de marca
 * @param {boolean} [bordered=false] - línea superior para separarla de la anterior
 */
const PageSection = ({ id, tone = "default", bordered = false, className = "", children, ...props }) => (
  <section
    id={id}
    className={["page-section", `page-section--${tone}`, bordered && "page-section--bordered", className].filter(Boolean).join(" ")}
    {...props}
  >
    <div className="page-section__inner">{children}</div>
  </section>
);

export default PageSection;
