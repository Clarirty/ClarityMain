import React, { useState } from "react";
import { Modal, useToast } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import { setCompanyCourseLimit } from "@/features/courses/services/courseService";

/** Cambia el cupo de cursos propios de la empresa (los globales de Clarity no lo consumen). */
const CompanyCapacityModal = ({ capacity, onClose, onSaved }) => {
  const toast = useToast();
  const { run, busy: isSaving } = useInFlight();
  const [limitDraft, setLimitDraft] = useState(String(capacity.limit));

  const handleSave = (event) => {
    event.preventDefault();
    const limit = Number(limitDraft);
    if (!Number.isInteger(limit) || limit < 0 || limit > 100000) {
      toast.error("Ingresa un cupo entero entre 0 y 100000.");
      return undefined;
    }
    return run(async () => {
      try {
        await setCompanyCourseLimit(capacity.companyId, limit);
        toast.success("Cupo de cursos actualizado.");
        onSaved(limit);
      } catch (error) {
        toast.error(error.message || "No pudimos actualizar el cupo.");
      }
    });
  };

  return (
    <Modal isOpen onClose={onClose} title="Ampliar capacidad de cursos" size="sm">
      <form className="modal-form" onSubmit={handleSave} noValidate>
        <Input id="company-course-limit" label="Cupo nuevo" type="number" min="0" max="100000" step="1" value={limitDraft} onChange={(event) => setLimitDraft(event.target.value)} disabled={isSaving} required fullWidth />
        <p className="modal-form__hint">Usa {capacity.used} cursos propios. Reducir el cupo no borra cursos existentes; solo bloquea nuevas creaciones si ya se alcanzó el límite.</p>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button type="submit" loading={isSaving}>Guardar cupo</Button>
        </div>
      </form>
    </Modal>
  );
};

export default CompanyCapacityModal;
