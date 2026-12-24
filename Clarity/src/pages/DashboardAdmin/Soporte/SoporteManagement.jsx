import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { TicketFormModal } from "@/components/feedback";
import { getTickets } from "@/features/tickets/services/ticketService";
import { mapTicketData } from "@/features/tickets/utils/ticketMapper";
import { Badge, EmptyState, Button } from "@/components/ui";
import { CheckCircle2, Loader, MessageSquare, MessageSquareText, Plus } from "lucide-react";
import { useToast, LoadError, RowsSkeleton } from "@/components/feedback";
import TicketDetailPanel from "./components/TicketDetailPanel";
import "./SoporteManagement.css";

// Cómo lee el estado quien pidió ayuda: en curso, esperando su cierre o cerrada (igual que los contadores).
const ROW_STATES = {
  resolved: { label: "Por cerrar", variant: "warning", icon: MessageSquareText },
  closed: { label: "Cerrada", variant: "success", icon: CheckCircle2 },
};
const rowState = (ticket) => ROW_STATES[ticket.statusKey] || { label: "En curso", variant: "info", icon: Loader };

/**
 * SoporteManagement — Panel para que los administradores interactúen con soporte.
 * Permite crear tickets, revisar respuestas de los desarrolladores y gestionar incidencias.
 */
const SoporteManagement = () => {
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(() => new URLSearchParams(window.location.search).get("newTicket") === "course-quota");
  const [tickets, setTickets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [openTicketId, setOpenTicketId] = useState(null);
  // Pantalla ancha: lista y detalle lado a lado (como en la captura). Angosta: el detalle abre como panel lateral.
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(min-width: 1024px)").matches);
  useEffect(() => {
    const query = window.matchMedia?.("(min-width: 1024px)");
    if (!query) return undefined;
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const activeTicketId = openTicketId ?? (wide ? tickets[0]?.id ?? null : null);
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
      .then((data) => { setTickets(data.map(mapTicketData)); setLoadError(""); })
      .catch((error) => {
        console.error("Error cargando tickets del admin:", error);
        setLoadError(error.message || "No pudimos cargar tus solicitudes de soporte.");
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
    { id: "open", label: "En curso", value: count("pending", "in_progress"), variant: "info", icon: Loader },
    { id: "resolved", label: "Por cerrar", value: count("resolved"), variant: "warning", icon: MessageSquareText },
    { id: "closed", label: "Cerradas", value: count("closed"), variant: "success", icon: CheckCircle2 },
  ];

  return (
    <div className="soporte-management">
      <header className="soporte-management__header">
        <div>
          <h1>Centro de soporte</h1>
          <p>Solicitudes de tu empresa al equipo de Clarity</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setIsModalOpen(true)}>Nueva solicitud</Button>
      </header>

      <dl className="soporte-stats" aria-label="Estado de tus solicitudes">
        {stats.map(stat => { const Icon = stat.icon; return <div key={stat.id} className={`soporte-stats__item soporte-stats__item--${stat.id}`}><dd>{isLoading || loadError ? "—" : stat.value}</dd><dt><Badge variant={stat.variant}><Icon size={12} aria-hidden="true" /> {stat.label}</Badge></dt></div>; })}
      </dl>

      <div className={`soporte-split${wide && activeTicketId ? " soporte-split--detail" : ""}`}>
      <section className="tickets-admin-list" aria-labelledby="soporte-list-title">
        <h2 id="soporte-list-title" className="sr-only">Solicitudes de tu empresa</h2>
        {isLoading ? (
          <RowsSkeleton label="Cargando tus solicitudes…" rows={4} />
        ) : loadError && !tickets.length ? (
          <LoadError title="No pudimos cargar esta sección" description={loadError} onRetry={fetchMyTickets} />
        ) : tickets.length > 0 ? (
          <ul className="admin-tickets-list">
            {tickets.map(ticket => (
              <li key={ticket.id}>
                <button type="button" className={`admin-ticket-row${ticket.id === activeTicketId ? " is-active" : ""}`} aria-current={ticket.id === activeTicketId ? "true" : undefined}
                  aria-label={`Abrir la solicitud ${ticket.title}`} onClick={() => setOpenTicketId(ticket.id)}>
                  <span className="admin-ticket-row__meta"><span>{ticket.reference} · {ticket.created_at ? new Date(ticket.created_at).toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(".", "").replace(" de ", " ") : ticket.date}</span><Badge variant={rowState(ticket).variant} dot={false}>{React.createElement(rowState(ticket).icon, { size: 12, "aria-hidden": true })} {rowState(ticket).label}</Badge></span>
                  <strong>{ticket.title}</strong>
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

      {activeTicketId && (
        <TicketDetailPanel key={activeTicketId} ticketId={activeTicketId} inline={wide} onClose={() => setOpenTicketId(null)} onChanged={fetchMyTickets} />
      )}
      </div>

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
