import React, { useState } from "react";
import "./Alert.css";

/**
 * Componente Alert – mensajes de estado
 *
 * @param {string}          variant     - "info" | "success" | "warning" | "danger"
 * @param {string}          title       - Título del alert (opcional)
 * @param {boolean}         dismissible - Muestra botón de cierre
 * @param {React.ReactNode} icon        - Ícono personalizado
 */
const Alert = ({
  children,
  variant = "info",
  title,
  dismissible = false,
  icon,
  className = "",
  ...props
}) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const defaultIcons = {
    info:    "ℹ",
    success: "✓",
    warning: "⚠",
    danger:  "✕",
  };

  const classes = ["alert", `alert--${variant}`, className].filter(Boolean).join(" ");

  return (
    <div className={classes} role="alert" {...props}>
      <span className="alert__icon" aria-hidden="true">
        {icon || defaultIcons[variant]}
      </span>
      <div className="alert__content">
        {title && <p className="alert__title">{title}</p>}
        <div className="alert__body">{children}</div>
      </div>
      {dismissible && (
        <button
          className="alert__close"
          onClick={() => setDismissed(true)}
          aria-label="Cerrar alerta"
        >
          ✕
        </button>
      )}
    </div>
  );
};

export default Alert;
