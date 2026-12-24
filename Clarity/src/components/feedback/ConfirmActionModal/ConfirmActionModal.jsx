import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import Modal from "../Modal/Modal";
import { Button } from "@/components/ui";
import { Input } from "@/components/form";
import "./ConfirmActionModal.css";

const LEVELS = { 1: "Reversible", 2: "Requiere motivo", 3: "Irreversible" };

/**
 * ConfirmActionModal — confirmación genérica para acciones reversibles o no
 * (suspender/reactivar/eliminar un acceso). Según la gravedad muestra el nivel,
 * la lista «Qué va a pasar» y, si la acción no se puede deshacer, pide escribir el nombre.
 *
 * @param {string} title
 * @param {string} [description]
 * @param {1|2|3} [level]               - gravedad que se anuncia arriba del cuerpo
 * @param {string[]} [consequences]     - lista «Qué va a pasar»
 * @param {string} [requireText]        - hay que escribirlo tal cual para poder confirmar
 * @param {string} confirmLabel
 * @param {"default"|"danger"} tone
 */
const ConfirmActionModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  level,
  consequences,
  requireText,
  confirmLabel = "Confirmar",
  tone = "default",
  isSubmitting = false,
}) => {
  const [typed, setTyped] = useState("");
  const [wasOpen, setWasOpen] = useState(isOpen);
  // Cada vez que se abre, el campo de confirmación arranca vacío.
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    setTyped("");
  }
  const blocked = Boolean(requireText) && typed.trim() !== requireText.trim();

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={isSubmitting} disabled={blocked}>
        {confirmLabel}
      </Button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="sm" footer={footer}>
      <div className="confirm-dialog">
        {level && (
          <p className="confirm-dialog__level">
            <ShieldAlert size={14} aria-hidden="true" />
            Nivel {level} · {LEVELS[level]}
          </p>
        )}
        {description && <p className="confirm-dialog__text">{description}</p>}
        {consequences?.length > 0 && (
          <div>
            <p className="confirm-dialog__label">Qué va a pasar</p>
            <ul className="confirm-dialog__list">
              {consequences.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        )}
        {requireText && (
          <Input label={`Escribe «${requireText}» para confirmar`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" fullWidth />
        )}
      </div>
    </Modal>
  );
};

export default ConfirmActionModal;
