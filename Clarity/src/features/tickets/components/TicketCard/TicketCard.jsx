import React from "react";
import { ArrowDown, ArrowUp, Equal, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui";

const PRIORITY_STYLE = { urgent: ["danger", ArrowUp], high: ["danger", ArrowUp], medium: ["warning", Equal], low: ["neutral", ArrowDown] };
import "./TicketCard.css";

/**
 * TicketCard — Representación en lista de un ticket en el panel izquierdo (Inbox).
 * Se opera con teclado (Enter o Espacio abren el ticket).
 *
 * @param {Object} ticket     - Objeto de datos del ticket
 * @param {boolean} isActive  - Si el ticket está seleccionado actualmente
 * @param {Function} onClick  - Función al hacer clic en la tarjeta
 * @param {Function} onDelete - Función para eliminar el ticket
 */
const TicketCard = ({ ticket, isActive, onClick, onDelete }) => {
  const handleDeleteClick = (e) => {
    e.stopPropagation();
    if (onDelete) onDelete(ticket);
  };

  const handleKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick?.();
    }
  };

  return (
    <div
      className={`sidebar-ticket-item ${isActive ? "active" : ""}`}
      role="button"
      tabIndex={0}
      aria-current={isActive ? "true" : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
    >
      {isActive && <div className="active-blue-strip" />}
      <div className="ticket-item-body">
        <div className="ticket-item-top"><span>{ticket.company}</span><span className="ticket-item-time" title={ticket.createdLabel}>{ticket.ageLabel}</span></div>
        <h4 className="ticket-item-title">{ticket.title}</h4>
        <div className="ticket-item-meta">{ticket.userName} · {ticket.reference}</div>
        <div className="ticket-item-badges">
          {ticket.priority && (() => { const [variant, Icon] = PRIORITY_STYLE[ticket.priorityKey] || PRIORITY_STYLE.medium; return <Badge variant={variant}><Icon size={12} aria-hidden="true" /> {ticket.priority}</Badge>; })()}
          <Badge variant={ticket.statusVariant || "neutral"}>{ticket.status}</Badge>
        </div>
      </div>
      <button
        type="button"
        className="ticket-delete-btn"
        onClick={handleDeleteClick}
        aria-label={`Eliminar ticket ${ticket.title}`}
        title="Eliminar ticket"
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
    </div>
  );
};

export default TicketCard;
