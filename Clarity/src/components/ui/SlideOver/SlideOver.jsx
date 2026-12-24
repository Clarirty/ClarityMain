import React, { useId } from "react";
import ReactDOM from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "@/hooks/useDialog";
import "./SlideOver.css";

/**
 * SlideOver — panel deslizante desde el borde derecho, para ver el detalle
 * de una fila sin navegar (empresa, usuario). Mismo patrón de portal que
 * Modal, pero anclado al borde en vez de centrado.
 *
 * @param {boolean} isOpen
 * @param {Function} onClose
 * @param {string} title
 * @param {string} description
 * @param {React.ReactNode} [badge] - estado junto al título
 * @param {React.ReactNode} [actions] - acciones junto al botón de cerrar
 * @param {"md"|"lg"|"xl"} [size="md"] - "lg" para paneles con tablas/listas que necesitan más espacio; "xl" para leer contenido largo (preguntas, historiales)
 * @param {React.ReactNode} [toolbar] - franja fija bajo el encabezado, por ejemplo las pestañas del panel
 * @param {React.ReactNode} [footer] - pie fijo con las acciones del panel
 * @param {string} [bodyClassName] - clase extra para el cuerpo del panel
 */
const SlideOver = ({ isOpen, onClose, title, description, badge, actions, size = "md", toolbar, footer, bodyClassName = "", children }) => {
  const dialogRef = useDialog(isOpen, onClose);
  const titleId = useId();

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <div className="slide-over-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className={`slide-over-panel slide-over-panel--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}>
        <header className="slide-over-header">
          <div className="slide-over-header-text">
            <div className="slide-over-title-row">
              <h3 id={titleId} className="slide-over-title">{title}</h3>
              {badge}
            </div>
            {description && <p className="slide-over-description">{description}</p>}
          </div>
          {actions && <div className="slide-over-actions">{actions}</div>}
          <button type="button" className="slide-over-close" onClick={onClose} aria-label="Cerrar panel">
            <X size={18} />
          </button>
        </header>
        {toolbar && <div className="slide-over-toolbar">{toolbar}</div>}
        <div className={`slide-over-body ${bodyClassName}`.trim()}>{children}</div>
        {footer && <footer className="slide-over-footer">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
};

export default SlideOver;
