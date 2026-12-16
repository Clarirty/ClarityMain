import React, { useState } from "react";
import { ConfirmActionModal, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Textarea } from "@/components/form";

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
        title="Aprobar curso"
        description={`«${course.title}»${course.provider_name ? ` de ${course.provider_name}` : ""} se publicará y quedará disponible para las empresas. El proveedor ya no podrá editarlo.`}
        confirmLabel="Aprobar y publicar"
      />
    );
  }

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button variant="danger" onClick={() => onConfirm(notes.trim())} loading={isSubmitting} disabled={!notes.trim()}>
        Rechazar curso
      </Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title="Rechazar curso" size="md" footer={footer}>
      <Textarea
        label={`Motivo del rechazo de «${course.title}»${course.provider_name ? ` (${course.provider_name})` : ""}`}
        fullWidth
        rows={5}
        maxLength={500}
        autoFocus
        placeholder="Explica qué debe corregir el proveedor antes de volver a enviarlo."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        helperText="El proveedor verá este mensaje en su curso."
      />
    </Modal>
  );
};

export default CourseReviewDialog;
