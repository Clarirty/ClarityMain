import React, { useRef, useState } from "react";
import { Briefcase, Plus, Trash2, Upload } from "lucide-react";
import { useInFlight } from "@/hooks/useInFlight";
import { Button, DataTable, InlineEmpty } from "@/components/ui";
import { Input } from "@/components/form";
import { Modal, Spinner, useConfirm, useToast } from "@/components/feedback";
import { createCompanyPosition, deleteCompanyPosition, uploadCompanyPositions } from "../../services/adminService";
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
const CompanyPositionsCard = ({ organizationId, positions, members, onChanged }) => {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const { run, isBusy } = useInFlight();
  const isSubmitting = isBusy("add");
  const isUploading = isBusy("upload");
  const fileInputRef = useRef(null);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newName.trim()) return undefined;
    return run(addPosition, "add");
  };

  const addPosition = async () => {
    try {
      await createCompanyPosition(organizationId, newName.trim());
      setNewName("");
      setAdding(false);
      onChanged();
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
      onChanged();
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
      onChanged();
    } catch (err) {
      toast.error(err.message || "No pudimos eliminar el cargo.");
    }
  };

  const peopleWith = (name) => (members ?? []).filter((member) => member.cargo === name).length;

  return (
    <>
      <div className="company-tab-bar">
        <p>{positions ? `${positions.length} ${positions.length === 1 ? "cargo definido" : "cargos definidos"}` : "Cargando cargos…"}</p>
        <Button variant="secondary" size="sm" iconLeft={<Upload size={16} />} onClick={handleUploadClick} loading={isUploading}>
          Cargar Excel
        </Button>
        <Button variant="secondary" size="sm" iconLeft={<Plus size={16} />} onClick={() => setAdding(true)}>
          Agregar cargo
        </Button>
        <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileSelected} style={{ display: "none" }} />
      </div>

      {positions === null ? (
        <div className="company-section-loading">
          <Spinner />
        </div>
      ) : positions.length === 0 ? (
        <InlineEmpty icon={<Briefcase size={14} />}>Todavía no hay cargos cargados para esta empresa.</InlineEmpty>
      ) : (
        <div className="company-table">
          <DataTable>
            <thead>
              <tr><th>Cargo</th><th className="col-num">Personas</th><th className="col-actions">Acción</th></tr>
            </thead>
            <tbody>
              {positions.map((position) => (
                <tr key={position.id}>
                  <td className="col-name">{position.name}</td>
                  <td className="col-num">{members ? peopleWith(position.name) : "—"}</td>
                  <td className="col-actions">
                    <button type="button" className="company-member-cargo-edit-btn" onClick={() => handleDelete(position)} aria-label={`Eliminar cargo ${position.name}`}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}

      <Modal isOpen={adding} onClose={() => setAdding(false)} title="Agregar cargo" size="sm">
        <form className="modal-form" onSubmit={handleAdd}>
          <Input label="Nombre del cargo" placeholder="Ej. Analista de datos" value={newName} onChange={(e) => setNewName(e.target.value)} fullWidth autoFocus />
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancelar</Button>
            <Button type="submit" loading={isSubmitting} disabled={!newName.trim()}>Agregar cargo</Button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </>
  );
};

export default CompanyPositionsCard;
