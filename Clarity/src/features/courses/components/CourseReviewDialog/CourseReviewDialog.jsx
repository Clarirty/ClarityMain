import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { ConfirmActionModal, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Textarea } from "@/components/form";
import "@/components/feedback/ConfirmActionModal/ConfirmActionModal.css";

/**
 * Diálogo de revisión de un curso de proveedor (panel Developer).
 * Aprobar pide solo confirmación; rechazar exige el motivo, que el proveedor
 * verá en la tarjeta del curso para poder corregirlo.
 *
 * @param {"approved"|"rejected"} decision
 * @param {(notes?: string) => void} onConfirm
 */
const CourseReviewDialog = ({ course, decision, onClose, onConfirm, isSubmitting }) => {
  const [notes, setNotes] = useState("");

  if (decision === "approved") {
    return (
      <ConfirmActionModal
        isOpen
        onClose={onClose}
        onConfirm={() => onConfirm()}
        isSubmitting={isSubmitting}
        title="Aprobar y publicar"
        level={1}
        consequences={[
          `«${course.title}»${course.provider_name ? ` de ${course.provider_name}` : ""} se publicará y quedará disponible para las empresas.`,
          "El proveedor ya no podrá editarlo.",
        ]}
        confirmLabel="Aprobar y publicar"
      />
    );
  }

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button variant="danger" onClick={() => onConfirm(notes.trim())} loading={isSubmitting} disabled={!notes.trim()}>
        Rechazar
      </Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title="Rechazar curso" size="sm" footer={footer}>
      <div className="confirm-dialog">
      <p className="confirm-dialog__level"><ShieldAlert size={14} aria-hidden="true" /> Nivel 2 · Requiere motivo</p>
      <div>
        <p className="confirm-dialog__label">Qué va a pasar</p>
        <ul className="confirm-dialog__list">
          <li>{course.provider_name || "El proveedor"} verá el motivo y podrá corregir «{course.title}».</li>
          <li>El curso no se publica.</li>
          <li>Queda en el historial de revisión.</li>
        </ul>
      </div>
      <Textarea
        label="Motivo (queda en el historial)"
        fullWidth
        rows={5}
        maxLength={500}
        autoFocus
        placeholder="Explica qué debe corregir el proveedor antes de volver a enviarlo."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        helperText="El proveedor verá este mensaje en su curso."
      />
      </div>
    </Modal>
  );
};

export default CourseReviewDialog;
