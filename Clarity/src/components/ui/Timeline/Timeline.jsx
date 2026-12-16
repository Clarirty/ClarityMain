import React from "react";
import "./Timeline.css";

/**
 * Timeline — Contenedor para una lista de eventos
 */
export const Timeline = ({ children, className = "" }) => {
  return (
    <div className={`timeline-container ${className}`}>
      {children}
    </div>
  );
};

/**
 * TimelineItem — Un evento individual en la línea de tiempo
 * 
 * @param {node} icon - Avatar, icono, o badge para el lado izquierdo
 * @param {node} title - Título principal o nombre del usuario
 * @param {string} time - Tiempo transcurrido (ej: "Hace 10 min")
 * @param {node} content - Texto o descripción del evento
 * @param {node} rightContent - (Opcional) Contenido a la derecha, como un Badge de estado
 */
export const TimelineItem = ({ icon, title, time, content, rightContent }) => {
  return (
    <div className="timeline-item">
      <div className="timeline-icon-wrapper">
        {icon}
      </div>
      <div className="timeline-content">
        <div className="timeline-header">
          <span className="timeline-title">{title}</span>
          {time && <span className="timeline-time">{time}</span>}
        </div>
        <div className="timeline-body">
          <div className="timeline-text">{content}</div>
          {rightContent && <div className="timeline-right">{rightContent}</div>}
        </div>
      </div>
    </div>
  );
};
