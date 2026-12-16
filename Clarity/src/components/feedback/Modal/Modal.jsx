import React, { useId } from "react";
import ReactDOM from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import "./Modal.css";

/**
 * Componente Modal - Ventana emergente premium
 * 
 * @param {boolean} isOpen      - Controla la visibilidad
 * @param {Function} onClose    - Función para cerrar el modal
 * @param {string} title        - Título opcional
 * @param {string} size         - "sm" | "md" | "lg" | "xl"
 * @param {boolean} closeOnOverlay - Si cierra al hacer click fuera
 * @param {boolean} closeOnEscape  - Si cierra con la tecla Escape
 * @param {boolean} hideClose      - Oculta el botón de cerrar (por ejemplo mientras se guarda)
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  size = "md",
  closeOnOverlay = true,
  footer,
  closeOnEscape = true,
  hideClose = false,
}) => {
  const dialogRef = useDialog(isOpen, onClose, { closeOnEscape });
  const titleId = useId();

  if (!isOpen) return null;

  const handleOverlayClick = (e) => {
    if (closeOnOverlay && e.target.classList.contains("modal-overlay")) {
      onClose();
    }
  };

  return ReactDOM.createPortal(
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div
        ref={dialogRef}
        className={`modal-content modal-content--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        <header className="modal-header">
          {title && <h3 id={titleId} className="modal-title">{title}</h3>}
          {!hideClose && (
            <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar modal">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          )}
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
