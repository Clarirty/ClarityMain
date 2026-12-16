import React from "react";
import "./EmptyState.css";

/**
 * EmptyState — Componente global para estados vacíos.
 *
 * @param {node} icon        - Icono a mostrar (ej. <ClipboardList size={40} />)
 * @param {string} title     - Título principal
 * @param {string} description - Texto descriptivo secundario
 * @param {node} action      - Elemento de acción (ej. un <Button>)
 * @param {string} variant   - "default" (recuadro punteado) | "soft" (tarjeta suave con degradado; el estilo de Evaluaciones)
 * @param {string} tone      - Solo con variant="soft": "blue" | "teal"
 * @param {string} className - Clases CSS adicionales
 */
const EmptyState = ({ icon, title, description, action, variant = "default", tone = "blue", className = "" }) => {
  const classes = ["empty-state-container", variant === "soft" && `empty-state-container--soft empty-state-container--${tone}`, className].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      {icon && <div className="empty-state__icon">{icon}</div>}
      {title && <h3 className="empty-state__title">{title}</h3>}
      {description && <p className="empty-state__desc">{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
};

export default EmptyState;
