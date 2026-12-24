import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { TicketFormModal } from "@/components/feedback";
import { getTickets } from "@/features/tickets/services/ticketService";
import { mapTicketData } from "@/features/tickets/utils/ticketMapper";
import { Badge, EmptyState, Button } from "@/components/ui";
import { MessageSquare, Plus } from "lucide-react";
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

  const count = (...keys) => tickets.filter(t => keys.includes(t.statusKey)).length;
  const stats = [
    { id: "open", label: "En curso", value: count("pending", "in_progress") },
    { id: "resolved", label: "Por cerrar", value: count("resolved") },
    { id: "closed", label: "Cerradas", value: count("closed") },
  ];

  return (
    <div className="soporte-management">
      <header className="soporte-management__header">
        <div>
          <h1>Centro de soporte</h1>
          <p>Solicitudes de tu empresa al equipo de Clarity.</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setIsModalOpen(true)}>Nueva solicitud</Button>
      </header>

      <dl className="soporte-stats" aria-label="Estado de tus solicitudes">
        {stats.map(stat => <div key={stat.id} className={`soporte-stats__item soporte-stats__item--${stat.id}`}><dt>{stat.label}</dt><dd>{isLoading ? "—" : stat.value}</dd></div>)}
      </dl>

      <section className="tickets-admin-list" aria-labelledby="soporte-list-title">
        <h2 id="soporte-list-title">Solicitudes de tu empresa</h2>
        {isLoading ? (
          <LoadingState label="Cargando tus solicitudes…" inline />
        ) : tickets.length > 0 ? (
          <ul className="admin-tickets-list">
            {tickets.map(ticket => (
              <li key={ticket.id}>
                <button type="button" className={`admin-ticket-row${ticket.statusKey === "resolved" ? " admin-ticket-row--attention" : ""}`}
                  aria-label={`Abrir la solicitud ${ticket.title}`} onClick={() => setOpenTicketId(ticket.id)}>
                  <span className="admin-ticket-row__meta"><span>{ticket.reference} · {ticket.date}</span><Badge variant={ticket.statusVariant}>{ticket.status}</Badge></span>
                  <strong>{ticket.title}</strong>
                  {ticket.description && <span className="admin-ticket-row__desc">{ticket.description}</span>}
                  <span className="admin-ticket-row__foot"><span>Prioridad {String(ticket.priority || "").toLowerCase()}</span><span className="admin-ticket-row__count"><MessageSquare size={14} aria-hidden="true" />{ticket.messageCount}<span className="sr-only"> mensajes</span></span></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<MessageSquare size={28} />}
            title="Aún no tienes solicitudes"
            description="Reporta un problema o pide ayuda al equipo de Clarity."
            action={<Button variant="primary" iconLeft={<Plus size={16} />} onClick={() => setIsModalOpen(true)}>Nueva solicitud</Button>}
          />
        )}
      </section>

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
