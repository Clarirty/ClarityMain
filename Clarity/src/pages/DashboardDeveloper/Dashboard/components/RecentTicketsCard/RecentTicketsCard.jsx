import React from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Button, EmptyState } from "@/components/ui";
import { Ticket, ArrowRight, Building2, User, CheckCircle2 } from "lucide-react";
import { PRIORITY_MAP, STATUS_MAP, formatMoment } from "@/features/tickets/utils/ticketMapper";
import DashboardCard from "../DashboardCard/DashboardCard";
import "./RecentTicketsCard.css";

/**
 * RecentTicketsCard — Muestra los tickets que requieren atención técnica inmediata.
 * Permite al desarrollador saltar directo a la resolución del ticket.
 *
 * @param {Array} tickets - Lista de tickets recientes (del payload del backend)
 */
const RecentTicketsCard = ({ tickets = [] }) => {
  const navigate = useNavigate();

  const handleOpenTickets = () => {
    navigate("/developer/tickets");
  };

  // La fila es un `div` clicable: se opera también con Enter o Espacio.
  const handleRowKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOpenTickets();
    }
  };

  return (
    <DashboardCard
      icon={<Ticket size={18} />}
      title="Bandeja de tickets prioritarios"
      subtitle="Solicitudes e incidencias técnicas que requieren atención"
      action={
        <Button variant="outline" size="sm" onClick={handleOpenTickets} iconRight={<ArrowRight size={14} />}>
          Gestionar tickets
        </Button>
      }
    >
      <div className="recent-tickets__body">
        {tickets.length === 0 ? (
          <div className="recent-tickets__empty">
            <EmptyState
              icon={<CheckCircle2 size={32} color="var(--success-fg)" />}
              title="Bandeja limpia"
              description="No hay incidencias técnicas ni tickets pendientes de atención en este momento."
            />
          </div>
        ) : (
          <div className="recent-tickets__list">
            {tickets.map((ticket) => {
              const priorityInfo = PRIORITY_MAP[ticket.priority] || { label: ticket.priority || "Media", color: "var(--amber-500)" };
              const statusInfo = STATUS_MAP[ticket.status] || { label: ticket.status, variant: "neutral" };
              const companyName = ticket.companies?.name || "Sin empresa";
              const reporterName = ticket.users?.full_name || ticket.users?.email || "Usuario";

              return (
                <div
                  key={ticket.id}
                  className="recent-ticket-row"
                  role="button"
                  tabIndex={0}
                  onClick={handleOpenTickets}
                  onKeyDown={handleRowKeyDown}
                >
                  <div className="recent-ticket-priority">
                    <span className="priority-indicator-dot" style={{ backgroundColor: priorityInfo.color }} />
                    <span className="priority-label" style={{ color: priorityInfo.color }}>
                      {priorityInfo.label}
                    </span>
                  </div>

                  <div className="recent-ticket-main">
                    <span className="recent-ticket-title">{ticket.title}</span>
                    <div className="recent-ticket-meta">
                      <span className="meta-item">
                        <Building2 size={13} /> {companyName}
                      </span>
                      <span className="meta-item">
                        <User size={13} /> {reporterName}
                      </span>
                      <span className="meta-time">{formatMoment(ticket.created_at)}</span>
                    </div>
                  </div>

                  <div className="recent-ticket-actions">
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                    <span className="action-hint">
                      Resolver <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardCard>
  );
};

export default RecentTicketsCard;
