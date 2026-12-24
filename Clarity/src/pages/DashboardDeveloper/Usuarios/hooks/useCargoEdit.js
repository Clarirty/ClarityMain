import { useState } from "react";
import { useToast } from "@/components/feedback";
import { updateEmployeeCargo } from "../services/adminService";

/**
 * Edición del cargo registrado de UNA persona (distinto del catálogo de cargos): corrige el dato
 * puntual, típicamente para resolver un conflicto de cargo (ver identityService.reconcileCargoStatus).
 */
export function useCargoEdit(organizationId, { run, isBusy }, onSaved) {
  const toast = useToast();
  const [email, setEmail] = useState(null);
  const [draft, setDraft] = useState("");

  const save = async () => {
    try {
      await updateEmployeeCargo(organizationId, email, draft);
      toast.success("Cargo actualizado. Si había un conflicto, se resuelve solo la próxima vez que la persona entre.");
      setEmail(null);
      onSaved();
    } catch (err) {
      toast.error(err.message || "No pudimos actualizar el cargo.");
    }
  };

  return {
    email, draft, setDraft,
    isSaving: isBusy("cargo"),
    start: (member) => { setEmail(member.email); setDraft(member.cargo ?? ""); },
    cancel: () => setEmail(null),
    save: () => {
      if (!draft) {
        toast.error("Elige un cargo.");
        return undefined;
      }
      return run(save, "cargo");
    },
  };
}
