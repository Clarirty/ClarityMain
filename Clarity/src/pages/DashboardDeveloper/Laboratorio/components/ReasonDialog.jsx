import React, { useId, useState } from "react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Textarea } from "@/components/form";

// Debe coincidir con el servidor (bankService: entre 3 y 200 caracteres, sin correos).
export const MIN_REASON = 3;
export const MAX_REASON = 200;

/**
 * Pide el motivo de una acción que deja huella (retirar, regenerar, marcar, pausar). Se monta solo mientras está abierto,
 * así cada vez empieza vacío. El botón se habilita cuando el motivo tiene el largo que acepta el servidor.
 */
const ReasonDialog = ({ title, description, confirmLabel, tone = "default", isSubmitting = false, onConfirm, onClose }) => {
  const [reason, setReason] = useState("");
  const fieldId = useId();
  const trimmed = reason.trim();
  const valid = trimmed.length >= MIN_REASON && trimmed.length <= MAX_REASON;

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
      <Button variant={tone === "danger" ? "danger" : "primary"} onClick={() => onConfirm(trimmed)} loading={isSubmitting} disabled={!valid}>{confirmLabel}</Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title={title} size="sm" footer={footer} hideClose={isSubmitting} closeOnOverlay={!isSubmitting}>
      <div className="reason-dialog">
        {description && <p className="reason-dialog__text">{description}</p>}
        <Textarea
          id={fieldId} label="Motivo" rows={3} maxLength={MAX_REASON} fullWidth autoFocus
          value={reason} onChange={event => setReason(event.target.value)}
          helperText={`Queda en el registro de eventos (${trimmed.length}/${MAX_REASON}). No escribas correos ni datos personales.`}
        />
      </div>
    </Modal>
  );
};

export default ReasonDialog;
