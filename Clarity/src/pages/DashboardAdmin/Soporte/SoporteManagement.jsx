import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { SectionHeader } from "@/components/layout";
import { TicketFormModal } from "@/components/feedback";
import { getTickets } from "@/features/tickets/services/ticketService";
import { mapTicketData } from "@/features/tickets/utils/ticketMapper";
import { Card, Badge, EmptyState, Button } from "@/components/ui";
import { Clock, CheckCircle2, Archive, MessageSquare, Plus } from "lucide-react";
import { useToast, LoadingState } from "@/components/feedback";
import TicketDetailPanel from "./components/TicketDetailPanel";
import "./SoporteManagement.css";

/**
 * SoporteManagement — Panel para que los administradores interactúen con soporte.
 * Permite crear tickets, revisar respuestas de los desarrolladores y gestionar incidencias.
 */
const SoporteManagement = () => {
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(() => new URLSearchParams(window.location.search).get("newTicket") === "course-quota");
  const [tickets, setTickets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [openTicketId, setOpenTicketId] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const quotaRequest = searchParams.get("newTicket") === "course-quota";
  const ticketDefaults = quotaRequest ? {
    title: "Solicitud de ampliación de cursos",
    description: "Queremos ampliar el cupo de creación de cursos propios para nuestra empresa.\n\nCuéntanos cuántos cursos adicionales necesitas y para qué equipo o iniciativa.",
    category: "billing",
    priority: "medium",
  } : null;

  // Cadena de promesas (y no async/await): así los cambios de estado quedan claramente
  // fuera del efecto que la llama al abrir la pantalla.
  const loadMyTickets = () =>
    // En un flujo real filtraríamos por el ID del admin actual
    getTickets()
      .then((data) => setTickets(data.map(mapTicketData)))
      .catch((error) => {
        console.error("Error cargando tickets del admin:", error);
        toast.error(error.message || "No pudimos cargar tus solicitudes de soporte.");
      })
      .finally(() => setIsLoading(false));

  // Tras crear una solicitud la lista se vuelve a cargar mostrando el indicador. Al abrir la
  // pantalla no hace falta marcarlo: isLoading ya empieza en true.
  const fetchMyTickets = () => {
    setIsLoading(true);
    return loadMyTickets();
  };

  // Solo al abrir la pantalla. `loadMyTickets` se vuelve a crear en cada render: como dependencia recargaría sin parar.
  useEffect(() => {
    loadMyTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeModal = () => {
    setIsModalOpen(false);
    if (quotaRequest) setSearchParams({}, { replace: true });
  };

  return (
    <div className="soporte-management">
      <SectionHeader 
        title="Centro de Soporte" 
        subtitle="Reporta problemas técnicos o solicita nuevas funcionalidades al equipo de desarrollo."
        actions={<Button iconLeft={<Plus size={16} />} onClick={() => setIsModalOpen(true)}>Nuevo ticket</Button>}
      />
      
      <div className="soporte-content">
        <div className="soporte-stats-grid">
          <Card className="stat-mini-card">
            <Clock size={18} className="icon-pending" />
            <div className="stat-info">
              <span className="stat-value">{tickets.filter(t => t.statusKey === "pending" || t.statusKey === "in_progress").length}</span>
              <span className="stat-label">En curso</span>
            </div>
          </Card>
          <Card className="stat-mini-card">
            <CheckCircle2 size={18} className="icon-resolved" />
            <div className="stat-info">
              <span className="stat-value">{tickets.filter(t => t.statusKey === "resolved").length}</span>
              <span className="stat-label">Por cerrar</span>
            </div>
          </Card>
          <Card className="stat-mini-card">
            <Archive size={18} className="icon-closed" />
            <div className="stat-info">
              <span className="stat-value">{tickets.filter(t => t.statusKey === "closed").length}</span>
              <span className="stat-label">Cerradas</span>
            </div>
          </Card>
        </div>

        <div className="tickets-admin-list">
          <h3>Solicitudes de tu empresa</h3>
          {isLoading ? (
            <LoadingState label="Cargando tus solicitudes…" inline />
          ) : tickets.length > 0 ? (
            <div className="admin-tickets-grid">
              {tickets.map(ticket => (
                <Card key={ticket.id} className={`admin-ticket-card${ticket.statusKey === "resolved" ? " admin-ticket-card--attention" : ""}`} role="button" tabIndex={0}
                  aria-label={`Abrir la solicitud ${ticket.title}`}
                  onClick={() => setOpenTicketId(ticket.id)}
                  onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpenTicketId(ticket.id); } }}>
                  <div className="ticket-card-header">
                    <Badge variant={ticket.statusVariant}>{ticket.status}</Badge>
                    <span className="ticket-date"><b>{ticket.reference}</b> · {ticket.date}</span>
                  </div>
                  <h4>{ticket.title}</h4>
                  <p className="ticket-desc-preview">{ticket.description}</p>
                  <div className="ticket-card-footer">
                    <span className="priority-indicator" style={{ color: ticket.priorityColor }}>
                      ● {ticket.priority}
                    </span>
                    <div className="activity-count">
                      <MessageSquare size={14} />
                      <span>{ticket.messageCount}</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<MessageSquare size={32} />}
              title="Aún no tienes solicitudes"
              description="Reporta un problema o solicita nuevas funciones al equipo de desarrollo."
              action={
                <Button variant="primary" onClick={() => setIsModalOpen(true)}>
                  <Plus size={16} style={{ marginRight: '8px' }} />
                  Crear
                </Button>
              }
            />
          )}
        </div>
      </div>

      {openTicketId && (
        <TicketDetailPanel key={openTicketId} ticketId={openTicketId} onClose={() => setOpenTicketId(null)} onChanged={fetchMyTickets} />
      )}

      <TicketFormModal 
        key={quotaRequest ? "quota-request" : "new-ticket"}
        isOpen={isModalOpen} 
        onClose={closeModal}
        onSuccess={() => { fetchMyTickets(); if (quotaRequest) setSearchParams({}, { replace: true }); }}
        initialData={ticketDefaults}
      />
    </div>
  );
};

export default SoporteManagement;
