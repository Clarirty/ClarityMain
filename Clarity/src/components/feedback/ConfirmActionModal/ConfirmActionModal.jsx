import React from "react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";

/**
 * ConfirmActionModal — confirmación genérica para acciones reversibles o no
 * (suspender/reactivar/eliminar un acceso). Reemplaza al antiguo DeleteConfirmModal,
 * que solo cubre el caso "eliminar".
 *
 * @param {string} title
 * @param {string} description
 * @param {string} confirmLabel
 * @param {"default"|"danger"} tone
 */
const ConfirmActionModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirmar",
  tone = "default",
  isSubmitting = false,
}) => {
  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={isSubmitting}>
        {confirmLabel}
      </Button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="sm" footer={footer}>
      <p style={{ margin: 0, color: "var(--clr-text-main)", fontSize: "0.9375rem", lineHeight: 1.6 }}>
        {description}
      </p>
    </Modal>
  );
};

export default ConfirmActionModal;
