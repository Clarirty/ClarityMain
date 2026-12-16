import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { Image as ImageIcon, X } from 'lucide-react';
import { useDialog } from '@/hooks/useDialog';
import './TicketAttachment.css';

/** Visor emergente: la captura a pantalla completa sobre un fondo oscuro. Se cierra con la X, Escape o un clic fuera. */
function AttachmentViewer({ src, onClose }) {
  const dialogRef = useDialog(true, onClose);
  const [failed, setFailed] = useState(false);
  return ReactDOM.createPortal(
    <div className="ticket-attachment-viewer" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} className="ticket-attachment-viewer__dialog" role="dialog" aria-modal="true" aria-label="Captura adjunta al ticket" tabIndex={-1}>
        <button type="button" className="ticket-attachment-viewer__close" onClick={onClose} aria-label="Cerrar imagen"><X size={22} aria-hidden="true" /></button>
        {failed
          ? <p className="ticket-attachment-viewer__error">No pudimos mostrar esta imagen.</p>
          : <img src={src} alt="Captura adjunta al ticket" onError={() => setFailed(true)} />}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Captura adjunta a un ticket: un botoncito "Ver imagen" dentro del mensaje que abre el ticket.
 * La imagen no se carga en la página; se abre en un visor emergente.
 */
export default function TicketAttachment({ src }) {
  const [open, setOpen] = useState(false);
  if (!src) return null;
  return <>
    <button type="button" className="ticket-attachment-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <ImageIcon size={14} aria-hidden="true" /> Ver imagen
    </button>
    {open && <AttachmentViewer src={src} onClose={() => setOpen(false)} />}
  </>;
}
