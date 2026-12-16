import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import "./Disclosure.css";

/**
 * Disclosure — sección que se despliega para mostrar su contenido (competencia con sus preguntas, explicación de una respuesta).
 * Sirve sin controlar (`defaultOpen`) o controlada desde fuera (`open` + `onToggle`), para «expandir todo».
 *
 * @param {React.ReactNode} title
 * @param {React.ReactNode} [meta] - contadores o etiquetas a la derecha del título
 * @param {boolean} [open] - estado controlado
 * @param {boolean} [defaultOpen=false]
 * @param {(open: boolean) => void} [onToggle]
 * @param {"card"|"plain"} [variant="card"] - "plain": sin marco, para un detalle dentro de otra tarjeta
 */
const Disclosure = ({ title, meta, open, defaultOpen = false, onToggle, variant = "card", children, className = "" }) => {
  const [inner, setInner] = useState(defaultOpen);
  const bodyId = useId();
  const isOpen = open ?? inner;

  const toggle = () => {
    if (open === undefined) setInner(!isOpen);
    onToggle?.(!isOpen);
  };

  return (
    <section className={["disclosure", `disclosure--${variant}`, isOpen && "is-open", className].filter(Boolean).join(" ")}>
      <button type="button" className="disclosure__header" aria-expanded={isOpen} aria-controls={bodyId} onClick={toggle}>
        <span className="disclosure__title">{title}</span>
        {meta && <span className="disclosure__meta">{meta}</span>}
        <ChevronDown size={16} className="disclosure__chevron" aria-hidden="true" />
      </button>
      {isOpen && <div id={bodyId} className="disclosure__body">{children}</div>}
    </section>
  );
};

export default Disclosure;
