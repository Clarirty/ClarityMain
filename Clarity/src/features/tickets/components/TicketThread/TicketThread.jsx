import React, { useEffect, useRef } from "react";
import { Avatar } from "@/components/ui";
import TicketAttachment from "../TicketAttachment/TicketAttachment";
import "./TicketThread.css";

/**
 * Primer mensaje del chat: la solicitud tal como llegó, con su contexto
 * (empresa, categoría, prioridad) y, si trae captura, el botón para verla.
 */
function OpeningMessage({ ticket, meId }) {
  const isMine = Boolean(meId) && ticket.user_id === meId;
  const author = ticket.userName || "Usuario desconocido";
  return (
    <li className={`ticket-thread__message ticket-thread__opening${isMine ? " is-mine" : ""}`}>
      <Avatar name={author} size="xs" className="ticket-thread__avatar" />
      <div className="ticket-thread__bubble">
        <div className="ticket-thread__meta">
          <strong>{isMine ? "Tú" : author}</strong>
          <span>{isMine ? "abriste la solicitud" : "abrió la solicitud"}</span>
          <time>{ticket.createdLabel}</time>
        </div>
        <p className="ticket-thread__title">{ticket.title}</p>
        <p>{ticket.description || "Sin descripción."}</p>
        <ul className="ticket-thread__context" aria-label="Contexto de la solicitud">
          {ticket.company && <li>{ticket.company}</li>}
          <li>{ticket.categoryLabel || "Sin categoría"}</li>
          <li>
            <span className="ticket-thread__dot" style={{ background: ticket.priorityColor || "var(--text-muted)" }} aria-hidden="true" />
            Prioridad {(ticket.priority || "sin definir").toLowerCase()}
          </li>
        </ul>
        <TicketAttachment src={ticket.attachment_url} />
      </div>
    </li>
  );
}

/**
 * TicketThread — el ticket como chat: abre con la solicitud y su contexto, y
 * siguen los comentarios de las dos partes y los cambios de estado que registra
 * el sistema. Lo comparten Tickets (equipo de Clarity) y Soporte
 * (administrador de empresa), así ambos ven lo mismo.
 *
 * @param {object} ticket   - ticket del mapper; su solicitud es el primer mensaje
 * @param {Array}  activity - `ticket.activity` del mapper
 * @param {string} meId     - id de quien mira, para marcar sus propios mensajes
 */
const TicketThread = ({ ticket, activity = [], meId }) => {
  const listRef = useRef(null);

  // Al abrir otro ticket o llegar un mensaje, el chat baja al último.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [ticket?.id, activity.length]);

  return (
    <ol ref={listRef} className="ticket-thread" aria-label="Conversación del ticket">
      {ticket && <OpeningMessage ticket={ticket} meId={meId} />}
      {activity.map(item => item.type === "message" ? (
        <li key={item.id} className={`ticket-thread__message${item.userId === meId ? " is-mine" : ""}${item.isTeam ? " is-team" : ""}`}>
          <Avatar name={item.userName || "Usuario"} size="xs" className="ticket-thread__avatar" />
          <div className="ticket-thread__bubble">
            <div className="ticket-thread__meta">
              <strong>{item.userId === meId ? "Tú" : item.userName}</strong>
              {item.isTeam && <span className="ticket-thread__badge">Equipo de Clarity</span>}
              <time>{item.when}</time>
            </div>
            <p>{item.content}</p>
          </div>
        </li>
      ) : (
        <li key={item.id} className="ticket-thread__event">
          <span>{item.userId === meId ? "Tú" : item.userName} · {item.content} · <time>{item.when}</time></span>
        </li>
      ))}
      {!activity.length && <li className="ticket-thread__empty">Aún no hay respuestas.</li>}
    </ol>
  );
};

export default TicketThread;
