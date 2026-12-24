import React, { useCallback, useEffect, useState } from "react";
import { Info, Lock } from "lucide-react";
import { SlideOver, Badge, Button } from "@/components/ui";
import { Alert, ConfirmActionModal, LoadingState, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { useInFlight } from "@/hooks/useInFlight";
import { getTicketById, addActivity, updateStatus } from "@/features/tickets/services/ticketService";
import { mapTicketData } from "@/features/tickets/utils/ticketMapper";
import TicketThread from "@/features/tickets/components/TicketThread/TicketThread";
import "./TicketDetailPanel.css";

const MAX_REPLY = 2000;

/**
 * TicketDetailPanel — seguimiento de una solicitud de soporte para el administrador, como un chat que ocupa todo el
 * panel: la conversación con el equipo de Clarity, que abre con la solicitud, y abajo, siempre a la vista, la caja para
 * responder y cerrar la solicitud. Cuando el equipo la marca como
 * completada, puede cerrarla o escribir para reabrirla.
 */
export default function TicketDetailPanel({ ticketId, onClose, onChanged, inline = false }) {
  const toast = useToast();
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const { run, busy: isSending } = useInFlight();
  const [confirmClose, setConfirmClose] = useState(false);

  // Cadena de promesas (y no async/await): los cambios de estado quedan fuera del efecto que la llama.
  const load = useCallback(
    () =>
      getTicketById(ticketId)
        .then((data) => {
          setTicket(mapTicketData(data));
          setError("");
        })
        .catch((cause) => setError(cause.message || "No pudimos cargar esta solicitud.")),
    [ticketId]
  );

  // El panel se monta de nuevo por cada solicitud (key en el padre), así que parte siempre "cargando".
  useEffect(() => { load(); }, [load]);

  // Una sola acción a la vez: un doble clic no envía dos comentarios.
  const send = () => {
    if (!reply.trim()) return undefined;
    return run(async () => {
      try {
        await addActivity(ticketId, reply.trim());
        setReply("");
        toast.success(ticket.statusKey === "resolved" ? "Enviamos tu comentario y reabrimos la solicitud." : "Comentario enviado.");
        await load();
        onChanged();
      } catch (cause) {
        toast.error(cause.message);
      }
    });
  };

  const close = () =>
    run(async () => {
      try {
        await updateStatus(ticketId, "closed");
        toast.success("Solicitud cerrada.");
        setConfirmClose(false);
        await load();
        onChanged();
      } catch (cause) {
        toast.error(cause.message);
      }
    });

  const onSubmit = (event) => { event.preventDefault(); send(); };
  // Ctrl + Enter (o Cmd + Enter) envía; Enter solo hace un salto de línea.
  const onKeyDown = (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); send(); }
  };

  const isClosed = ticket?.statusKey === "closed";
  const isResolved = ticket?.statusKey === "resolved";

  const content = (
    <>
      {error && <Alert variant="danger" icon={<Info size={18} />}>{error}</Alert>}
      {!ticket && !error && <LoadingState label="Cargando la solicitud…" />}
      {ticket && (
        <div className="ticket-detail-panel">
          <section className="ticket-detail-panel__thread" aria-label="Conversación">
            <TicketThread ticket={ticket} activity={ticket.activity} meId={user?.id} />
          </section>

          {isClosed ? (
            <p className="ticket-detail-panel__closed">
              <Lock size={15} aria-hidden="true" />
              Esta solicitud está cerrada. Si necesitas algo más, crea una nueva.
            </p>
          ) : (
            <form className="ticket-detail-panel__composer" onSubmit={onSubmit}>
              <label className="ticket-detail-panel__box">
                <span>Responder</span>
                <textarea
                  rows={3}
                  maxLength={MAX_REPLY}
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  onKeyDown={onKeyDown}
                  aria-label={isResolved ? "¿Sigue el problema? Cuéntanos" : "Escribe un mensaje al equipo de Clarity"}
                  placeholder={isResolved ? "¿Sigue el problema? Cuéntanos y la reabrimos…" : "Escribe tu respuesta"}
                />
              </label>
              <div className="ticket-detail-panel__actions">
                <span className="ticket-detail-panel__tip">{reply.length > MAX_REPLY * 0.8 ? `${reply.length}/${MAX_REPLY}` : "Ctrl + Enter para enviar"}</span>
                <Button size="sm" type="button" variant={isResolved ? "outline" : "ghost"} onClick={() => setConfirmClose(true)} disabled={isSending}>
                  {isResolved ? "Confirmar y cerrar" : "Cerrar solicitud"}
                </Button>
                <Button type="submit" size="sm" loading={isSending} disabled={!reply.trim()}>
                  {isResolved ? "Enviar y reabrir" : "Enviar"}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      <ConfirmActionModal
        isOpen={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={close}
        isSubmitting={isSending}
        title="¿Cerrar esta solicitud?"
        description="Quedará cerrada y ya no podrás comentar en ella. Si necesitas algo más, tendrás que crear una solicitud nueva."
        confirmLabel="Cerrar solicitud"
      />
    </>
  );

  // En pantallas anchas va junto a la lista (como en la captura); en angostas, como panel lateral.
  if (inline) {
    return (
      <section className="ticket-detail-inline" aria-label={ticket?.title || "Solicitud de soporte"}>
        <header className="ticket-detail-inline__head">
          <h2>{ticket?.title || "Solicitud de soporte"}</h2>
          {ticket && <p>{ticket.reference} · {ticket.categoryLabel} · enviada {ticket.createdLabel}</p>}
        </header>
        <div className="ticket-detail-inline__body">{content}</div>
      </section>
    );
  }

  return (
    <SlideOver
      isOpen
      onClose={onClose}
      size="lg"
      bodyClassName={ticket ? "ticket-detail-panel__body" : ""}
      title={ticket?.title || "Solicitud de soporte"}
      badge={ticket ? <Badge variant={ticket.statusVariant}>{ticket.status}</Badge> : null}
      description={ticket ? `${ticket.reference} · ${ticket.categoryLabel} · enviada ${ticket.createdLabel}` : undefined}
    >
      {content}
    </SlideOver>
  );
}
