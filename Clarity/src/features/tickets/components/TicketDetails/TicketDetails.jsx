import React, { useState } from "react";
import { Send, CheckCircle2 } from "lucide-react";
import { addActivity, updateStatus } from "../../services/ticketService";
import { Select, Textarea } from "@/components/form";
import { Button } from "@/components/ui";
import { Alert, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { useInFlight } from "@/hooks/useInFlight";
import { STATUS_OPTIONS } from "../../utils/ticketMapper";
import TicketThread from "../TicketThread/TicketThread";
import "./TicketDetails.css";

/**
 * TicketDetails — detalle del ticket para el equipo de Clarity, como un chat:
 * el primer mensaje es la solicitud con su contexto y debajo va la respuesta. Los comentarios se firman con la sesión
 * de quien responde y la persona que abrió el ticket recibe un correo.
 */
const TicketDetails = ({ ticket, onUpdate }) => {
  const toast = useToast();
  const { user } = useAuth();
  const [reply, setReply] = useState("");
  const { run: guard, busy: isSubmitting } = useInFlight();

  if (!ticket) {
    return (
      <div className="ticket-view-empty-journal">
        <p>Selecciona un ticket de la lista para ver el detalle</p>
      </div>
    );
  }

  // Una sola acción a la vez: un doble clic en "Enviar" no manda dos respuestas.
  const run = (action, successMessage) =>
    guard(async () => {
      try {
        await action();
        toast.success(successMessage);
        if (onUpdate) onUpdate();
      } catch (err) {
        toast.error(err.message || "No pudimos completar la acción.");
      }
    });

  const handleStatusChange = value => run(() => updateStatus(ticket.id, value), "Estado actualizado.");

  const handleSend = ({ complete }) => run(async () => {
    await addActivity(ticket.id, reply.trim());
    if (complete) await updateStatus(ticket.id, "resolved");
    setReply("");
  }, complete ? "Respuesta enviada y ticket completado." : "Respuesta enviada.");

  const isClosed = ticket.statusKey === "closed";

  return (
    <div className="ticket-detail-redesign">
      <section className="ticket-conv" aria-label="Conversación del ticket">
      <header className="ticket-redesign-header">
        <h2 className="ticket-title-main">{ticket.title}</h2>
        <p className="ticket-redesign-sub">{ticket.reference} · {ticket.company}</p>
      </header>

      <div className="ticket-chat">
        <TicketThread ticket={ticket} activity={ticket.activity} meId={user?.id} />

        {isClosed ? (
          <div className="ticket-chat__closed">
            <Alert variant="info" icon={<CheckCircle2 size={18} />}>
              Este ticket está cerrado. Si lo reabres desde el estado, la persona podrá volver a comentar.
            </Alert>
          </div>
        ) : (
          <div className="resolution-form-section">
            <Textarea
              id="ticket-reply"
              aria-label={`Responder a ${ticket.userName || "la persona"}`}
              fullWidth
              placeholder={`Responde a ${ticket.userName || "la persona"}. Le llega por correo y la ve en su sección de Soporte.`}
              rows={2}
              maxLength={2000}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
            <div className="resolution-actions-bar">
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleSend({ complete: false })}
                disabled={isSubmitting || !reply.trim()}
                iconLeft={<Send size={15} />}
              >
                Enviar respuesta
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSend({ complete: true })}
                disabled={isSubmitting || !reply.trim()}
                iconLeft={<CheckCircle2 size={15} />}
              >
                Enviar y marcar completado
              </Button>
            </div>
          </div>
        )}
      </div>
      </section>

      <aside className="ticket-ficha" aria-label="Datos del ticket">
        <Select
          label="Estado"
          options={STATUS_OPTIONS}
          value={ticket.statusKey}
          onChange={handleStatusChange}
          className="status-custom-select"
        />
        <dl className="ticket-ficha__list">
          <div><dt>Prioridad</dt><dd>{ticket.priority || "Sin prioridad"}</dd></div>
          <div><dt>Categoría</dt><dd>{ticket.categoryLabel || "Sin categoría"}</dd></div>
          <div><dt>Solicitante</dt><dd>{ticket.userName}</dd></div>
          <div><dt>Empresa</dt><dd>{ticket.company}</dd></div>
          <div><dt>Creado</dt><dd>{ticket.createdLabel}</dd></div>
          <div><dt>ID</dt><dd className="ticket-ficha__mono">{ticket.reference}</dd></div>
        </dl>
      </aside>
    </div>
  );
};

export default TicketDetails;
