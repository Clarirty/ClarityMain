import React, { useState, useEffect, useRef } from "react";
import { Button, EmptyState } from "@/components/ui";
import { FilterBar } from "@/components/form";
import { TicketFormModal, LoadError, LoadingState, RowsSkeleton, useConfirm, useToast } from "@/components/feedback";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { useInFlight } from "@/hooks/useInFlight";
import TicketCard from "./components/TicketCard/TicketCard";
import TicketDetails from "./components/TicketDetails/TicketDetails";
import { getTickets, getTicketById, deleteTicket } from "./services/ticketService";
import { mapTicketData, STATUS_OPTIONS } from "./utils/ticketMapper";
import "./TicketsManagement.css";

/**
 * TicketsManagement — Módulo de gestión de tickets de soporte técnico.
 * Lista los tickets, permite filtrarlos por estado, ver sus detalles
 * en una interfaz de email y responder/cerrar tickets en un diario de actividad.
 */
const TicketsManagement = () => {
  const [activeStatus, setActiveStatus] = useState("pending");
  const [tickets, setTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [selectedTicketDetails, setSelectedTicketDetails] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  // En teléfono se ve la bandeja o el detalle, no los dos.
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const toast = useToast();
  // Última petición lanzada de cada tipo: si llega una respuesta vieja (cambiaste de filtro o de ticket
  // mientras cargaba) se descarta, en vez de pisar lo que se está viendo.
  const listRequest = useRef(0);
  const detailsRequest = useRef(0);

  // Cadenas de promesas (y no async/await): así los cambios de estado quedan claramente
  // fuera de los efectos que las llaman.
  const loadTickets = () => {
    const request = ++listRequest.current;
    return getTickets(activeStatus)
      .then((data) => {
        if (request !== listRequest.current) return;
        const mappedData = data.map(mapTicketData);
        setTickets(mappedData);
        setLoadFailed(false);

        // Auto-seleccionar el primero si no hay uno seleccionado (el valor actual se lee en la actualización,
        // no del cierre, que puede estar desactualizado).
        setSelectedTicketId((current) => current ?? mappedData[0]?.id ?? null);
      })
      .catch((error) => {
        if (request !== listRequest.current) return;
        console.error("Error cargando tickets:", error);
        setLoadFailed(true);
      })
      .finally(() => {
        if (request === listRequest.current) setIsLoading(false);
      });
  };

  const loadTicketDetails = (id) => {
    if (!id) return Promise.resolve();
    const request = ++detailsRequest.current;
    return getTicketById(id)
      .then((data) => {
        if (request === detailsRequest.current) setSelectedTicketDetails(mapTicketData(data));
      })
      .catch((error) => {
        if (request !== detailsRequest.current) return;
        console.error("Error cargando detalles del ticket:", error);
        toast.error("No pudimos cargar el detalle del ticket.");
      })
      .finally(() => {
        if (request === detailsRequest.current) setIsDetailsLoading(false);
      });
  };

  // Cargas iniciadas por una acción (actualizar, borrar, crear): muestran el indicador.
  const fetchTickets = () => {
    setIsLoading(true);
    return loadTickets();
  };

  const fetchTicketDetails = (id) => {
    if (!id) return undefined;
    setIsDetailsLoading(true);
    return loadTicketDetails(id);
  };

  // Cargas iniciadas por un cambio de filtro o de selección: el indicador se marca durante el
  // propio render (el patrón de React para reaccionar a un cambio de valor), no desde el efecto.
  const [loadedStatus, setLoadedStatus] = useState(activeStatus);
  if (loadedStatus !== activeStatus) {
    setLoadedStatus(activeStatus);
    setIsLoading(true);
  }

  const [detailsFor, setDetailsFor] = useState(null);
  if (detailsFor !== selectedTicketId) {
    setDetailsFor(selectedTicketId);
    if (selectedTicketId) setIsDetailsLoading(true);
  }

  // Se recarga solo cuando cambia el filtro de estado. `loadTickets` se vuelve a crear en cada render: como dependencia
  // recargaría la lista sin parar.
  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStatus]);

  useEffect(() => {
    if (selectedTicketId) {
      loadTicketDetails(selectedTicketId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTicketId]);

  const handleRefresh = () => {
    fetchTickets();
    if (selectedTicketId) fetchTicketDetails(selectedTicketId);
  };

  // La búsqueda mira título, empresa y referencia (#TCK-0001), como dice el placeholder.
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTickets = tickets.filter((t) =>
    [t.title, t.company, t.reference].some((field) => (field || "").toLowerCase().includes(normalizedQuery))
  );

  const { confirm, confirmDialog } = useConfirm();
  const { run } = useInFlight();

  const handleDeleteTicket = (ticketToDelete) => run(() => removeTicket(ticketToDelete), `delete-${ticketToDelete.id}`);

  const removeTicket = async (ticketToDelete) => {
    const confirmed = await confirm({
      title: "Eliminar ticket",
      description: `¿Estás seguro de que deseas eliminar el ticket "${ticketToDelete.title}"? Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteTicket(ticketToDelete.id);
      if (selectedTicketId === ticketToDelete.id) {
        setSelectedTicketId(null);
        setSelectedTicketDetails(null);
      }
      fetchTickets();
    } catch (err) {
      console.error("Error eliminando ticket:", err);
      toast.error(err.message || "No pudimos eliminar el ticket.");
    }
  };

  return (
    <div className="tickets-management-page">
      <header className="tickets-management-page__header">
        <h1>Tickets</h1>
        <p>Bandeja de soporte{activeStatus === "pending" && !isLoading && !loadFailed ? ` · ${tickets.length} ${tickets.length === 1 ? "pendiente" : "pendientes"}` : ""}</p>
      </header>

      <TicketFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchTickets}
      />

      {loadFailed && !isLoading ? (
        <LoadError title="No pudimos cargar los tickets" description="No se pudo conectar con el servidor. Inténtalo de nuevo." onRetry={fetchTickets} />
      ) : (
      <div className="tickets-main-card">
        <div className={`tickets-email-layout${detailOpen ? " tickets-email-layout--detail" : ""}`}>
          {/* Inbox Pane */}
          <aside className="tickets-inbox-pane">
            <div className="inbox-pane-header">
              <FilterBar
                search={{ placeholder: "Buscar empresa, asunto o ID", value: searchQuery, onChange: setSearchQuery }}
                pills={{ options: STATUS_OPTIONS, value: activeStatus, onChange: setActiveStatus }}
              />
              <span className="inbox-count" aria-live="polite">
                {isLoading ? "Cargando…" : `${filteredTickets.length} ${filteredTickets.length === 1 ? "ticket" : "tickets"}`}
              </span>
            </div>

            <div className="tickets-list-scroll">
              {isLoading && <RowsSkeleton label="Cargando tickets…" rows={4} />}
              {!isLoading && filteredTickets.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  ticket={ticket}
                  isActive={selectedTicketId === ticket.id}
                  onClick={() => { setSelectedTicketId(ticket.id); setDetailOpen(true); }}
                  onDelete={handleDeleteTicket}
                />
              ))}
              {!isLoading && filteredTickets.length === 0 && (
                <EmptyState
                  icon={<FileQuestion size={24} />}
                  title="No hay tickets"
                  description="No hay tickets en este estado."
                  className="mt-24"
                />
              )}
            </div>
          </aside>

          {/* Details Pane */}
          <main className="tickets-detail-pane">
            <Button variant="ghost" size="sm" className="tickets-back" iconLeft={<ArrowLeft size={14} />} onClick={() => setDetailOpen(false)}>Volver</Button>
            {isDetailsLoading && !selectedTicketDetails ? (
              <LoadingState label="Cargando detalles…" />
            ) : (
              <TicketDetails
                ticket={selectedTicketDetails}
                onUpdate={handleRefresh}
              />
            )}
          </main>
        </div>
      </div>
      )}
      {confirmDialog}
    </div>
  );
};

export default TicketsManagement;
