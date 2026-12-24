import React, { useId } from "react";
import "./SectionBlock.css";

/**
 * Bloque de contenido de una pantalla del panel: título de sección con línea inferior,
 * una acción opcional a la derecha (por ejemplo un enlace "Ver todos") y el contenido debajo.
 * El título es un h2 porque la página ya tiene su h1.
 */
const SectionBlock = ({ title, action, className = "", children, ...props }) => {
  const id = useId();
  return (
    <section className={["section-block", className].filter(Boolean).join(" ")} aria-labelledby={id} {...props}>
      <header className="section-block__head">
        <h2 id={id} className="section-block__title">{title}</h2>
        {action && <div className="section-block__action">{action}</div>}
      </header>
      {children}
    </section>
  );
};

export default SectionBlock;
