import React, { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { Button, SlideOver } from "@/components/ui";
import { Spinner, useToast } from "@/components/feedback";
import { Input } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import PanelBackLink from "../PanelBackLink/PanelBackLink";
import { setCompanyCourseLimit } from "@/features/courses/services/courseService";
import { getCompanyCourseCapacity } from "../../services/adminService";
import "../CompanyDetailPanel/CompanyDetailPanel.css";
import "./CompanyCourseCapacityView.css";

/** Vista "Configuración de la empresa": cuántos cursos propios usa y su cupo máximo. */
const CompanyCourseCapacityView = ({ organizationId, companyName, onBack, onClose }) => {
  const toast = useToast();
  const { run, busy: isSaving } = useInFlight();
  const [capacity, setCapacity] = useState(null);
  const [limitDraft, setLimitDraft] = useState("");

  useEffect(() => {
    let cancelled = false;
    getCompanyCourseCapacity(organizationId)
      .then((data) => {
        if (cancelled) return;
        setCapacity(data);
        setLimitDraft(String(data.limit));
      })
      .catch((error) => {
        if (cancelled) return;
        toast.error(error.message || "No pudimos cargar la capacidad de cursos.");
        onBack();
      });
    return () => {
      cancelled = true;
    };
    // Se carga una vez por empresa; los callbacks del padre no cambian lo que se pide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  const handleSave = (event) => {
    event.preventDefault();
    const limit = Number(limitDraft);
    if (!Number.isInteger(limit) || limit < 0 || limit > 100000 || !capacity) {
      toast.error("Ingresa un cupo entero entre 0 y 100000.");
      return undefined;
    }
    return run(async () => {
      try {
        await setCompanyCourseLimit(capacity.companyId, limit);
        setCapacity((current) => ({ ...current, limit }));
        toast.success("Cupo de cursos actualizado.");
      } catch (error) {
        toast.error(error.message || "No pudimos actualizar el cupo.");
      }
    });
  };

  return (
    <SlideOver isOpen onClose={onClose} title="Configuración de la empresa" description={companyName}>
      <PanelBackLink name={companyName} onClick={onBack} />
      {!capacity ? (
        <div className="company-section-loading"><Spinner /></div>
      ) : (
        <div className="company-course-capacity">
          <div className="company-course-capacity__summary">
            <span className="company-course-capacity__icon"><BookOpen size={20} /></span>
            <div>
              <strong>{capacity.used} de {capacity.limit} cursos propios</strong>
              <p>Los cursos globales de Clarity no consumen este cupo.</p>
            </div>
          </div>
          <form className="company-course-capacity__form" onSubmit={handleSave}>
            <Input id="company-course-limit" label="Cupo máximo de cursos propios" type="number" min="0" max="100000" step="1" value={limitDraft} onChange={(event) => setLimitDraft(event.target.value)} disabled={isSaving} required fullWidth />
            <p>Reducir el cupo no borra cursos existentes; solo bloquea nuevas creaciones si ya se alcanzó el límite.</p>
            <Button type="submit" loading={isSaving}>Guardar cupo</Button>
          </form>
        </div>
      )}
    </SlideOver>
  );
};

export default CompanyCourseCapacityView;
