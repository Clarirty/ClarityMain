import React from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Button, EmptyState } from "@/components/ui";
import { ArrowDown, ArrowUp, CheckCircle2, Equal } from "lucide-react";
import { PRIORITY_MAP, STATUS_MAP, formatMoment } from "@/features/tickets/utils/ticketMapper";
import DashboardCard from "../DashboardCard/DashboardCard";
import "./RecentTicketsCard.css";

/** Prioridad como badge con flecha, igual que en la captura. */
const PRIORITY_STYLE = {
  urgent: { variant: "danger", icon: ArrowUp },
  high: { variant: "danger", icon: ArrowUp },
  medium: { variant: "warning", icon: Equal },
  low: { variant: "neutral", icon: ArrowDown },
};

/**
 * RecentTicketsCard — la bandeja de tickets prioritarios como tabla: prioridad, asunto (con empresa y antigüedad),
 * estado y «Atender». Toda la fila lleva a Tickets.
 */
const RecentTicketsCard = ({ tickets = [] }) => {
  const navigate = useNavigate();
  const open = () => navigate("/developer/tickets");
  const onRowKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
  };

  return (
    <DashboardCard
      title="Bandeja de tickets prioritarios"
      action={<Button variant="ghost" size="sm" onClick={open}>Ver todos</Button>}
    >
      {tickets.length === 0 ? (
        <div className="recent-tickets__empty">
          <EmptyState
            icon={<CheckCircle2 size={32} color="var(--success-fg)" />}
            title="Bandeja limpia"
            description="No hay incidencias técnicas ni tickets pendientes de atención en este momento."
          />
        </div>
      ) : (
        <div className="recent-tickets__table">
          <div className="recent-tickets__head" aria-hidden="true">
            <span>Prioridad</span>
            <span>Asunto</span>
            <span>Estado</span>
            <span className="recent-tickets__action-head">Acción</span>
          </div>
          {tickets.map((ticket) => {
            const priority = PRIORITY_MAP[ticket.priority] || { label: ticket.priority || "Media" };
            const style = PRIORITY_STYLE[ticket.priority] || PRIORITY_STYLE.medium;
            const PriorityIcon = style.icon;
            const status = STATUS_MAP[ticket.status] || { label: ticket.status, variant: "neutral" };
            const company = ticket.companies?.name || "Sin empresa";
            return (
              <div key={ticket.id} className="recent-ticket-row" role="button" aria-label={`Atender: ${ticket.title}`} tabIndex={0} onClick={open} onKeyDown={onRowKeyDown}>
                <span><Badge variant={style.variant}><PriorityIcon size={12} aria-hidden="true" /> {priority.label}</Badge></span>
                <span className="recent-ticket-main">
                  <span className="recent-ticket-title">{ticket.title}</span>
                  <span className="recent-ticket-meta">{company} · {formatMoment(ticket.created_at)}</span>
                </span>
                <span><Badge variant={status.variant}>{status.label}</Badge></span>
                <span className="recent-ticket-actions">
                  <Button size="sm" variant="outline" tabIndex={-1} onClick={(event) => { event.stopPropagation(); open(); }}>Atender</Button>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </DashboardCard>
  );
};

export default RecentTicketsCard;
