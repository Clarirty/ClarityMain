import React, { useEffect, useRef, useState } from "react";
import { Briefcase, Plus, Upload, X } from "lucide-react";
import { useInFlight } from "@/hooks/useInFlight";
import { Button, InlineEmpty, PanelSection } from "@/components/ui";
import { Input } from "@/components/form";
import { Spinner, useConfirm, useToast } from "@/components/feedback";
import { createCompanyPosition, deleteCompanyPosition, listCompanyPositions, uploadCompanyPositions } from "../../services/adminService";
import "./CompanyPositionsCard.css";

/**
 * Catálogo de cargos de una empresa — lo administra el equipo de Clarity,
 * no la empresa cliente ni el empleado. De acá elige el admin al invitar
 * (InviteUserForm) y el empleado al confirmar en /onboarding; si no
 * coinciden, queda un conflicto de cargo (ver CargoConflict.jsx).
 *
 * Dos formas de cargar: una por una (el input de siempre) o de una sola vez
 * con un Excel (un cargo por fila, primera columna) — mismo patrón que ya
 * usa "Cargar Excel" para empleados (ver UploadEmployeesForm.jsx), para
 * cuando el catálogo real de la empresa ya existe en un archivo.
 */
const CompanyPositionsCard = ({ organizationId }) => {
  const toast = useToast();
  const [positions, setPositions] = useState(null);
  const [newName, setNewName] = useState("");
  const { run, isBusy } = useInFlight();
  const isSubmitting = isBusy("add");
  const isUploading = isBusy("upload");
  const fileInputRef = useRef(null);

  const load = React.useCallback(() => {
    listCompanyPositions(organizationId)
      .then(setPositions)
      .catch(() => setPositions([]));
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newName.trim()) return undefined;
    return run(addPosition, "add");
  };

  const addPosition = async () => {
    try {
      await createCompanyPosition(organizationId, newName.trim());
      setNewName("");
      load();
    } catch (err) {
      toast.error(err.message || "No pudimos crear el cargo.");
    }
  };

  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo después
    if (!file) return undefined;
    return run(() => uploadFile(file), "upload");
  };

  const uploadFile = async (file) => {
    try {
      const { created, skipped } = await uploadCompanyPositions(organizationId, file);
      load();
      if (created === 0) {
        toast.info("No había cargos nuevos en el archivo — ya estaban todos cargados.");
      } else if (skipped > 0) {
        toast.success(`Se agregaron ${created} cargos nuevos (${skipped} ya existían).`);
      } else {
        toast.success(`Se agregaron ${created} cargos.`);
      }
    } catch (err) {
      toast.error(err.message || "No pudimos leer el archivo.");
    }
  };

  const { confirm, confirmDialog } = useConfirm();

  const handleDelete = async (position) => {
    const ok = await confirm({
      title: "Eliminar cargo",
      level: 1,
      description: `«${position.name}» dejará de aparecer como opción al invitar personas y al completar el registro. A quienes ya lo tienen no se les cambia.`,
      confirmLabel: "Eliminar",
      tone: "danger",
    });
    if (ok) await run(() => removePosition(position.id), `delete-${position.id}`);
  };

  const removePosition = async (positionId) => {
    try {
      await deleteCompanyPosition(organizationId, positionId);
      load();
    } catch (err) {
      toast.error(err.message || "No pudimos eliminar el cargo.");
    }
  };

  return (
    <PanelSection
      title={`Cargos${positions && positions.length > 0 ? ` (${positions.length})` : ""}`}
      actions={
        <>
          <Button variant="secondary" size="sm" iconLeft={<Upload size={16} />} onClick={handleUploadClick} loading={isUploading}>
            Cargar Excel
          </Button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileSelected} style={{ display: "none" }} />
        </>
      }
    >
      <form className="company-positions-add" onSubmit={handleAdd}>
        <Input
          placeholder="Nombre del cargo (ej. Analista de Datos)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          fullWidth
          size="sm"
        />
        <button type="submit" className="company-positions-add-btn" disabled={isSubmitting || !newName.trim()} aria-label="Agregar cargo">
          <Plus size={16} />
        </button>
      </form>

      {positions === null ? (
        <div className="company-section-loading">
          <Spinner />
        </div>
      ) : positions.length === 0 ? (
        <InlineEmpty icon={<Briefcase size={14} />}>Todavía no hay cargos cargados para esta empresa.</InlineEmpty>
      ) : (
        <div className="company-positions-list">
          {positions.map((position) => (
            <span key={position.id} className="company-positions-tag">
              {position.name}
              <button type="button" onClick={() => handleDelete(position)} aria-label={`Eliminar cargo ${position.name}`}>
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {confirmDialog}
    </PanelSection>
  );
};

export default CompanyPositionsCard;
