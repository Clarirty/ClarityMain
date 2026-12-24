import React, { useState } from "react";
import { Ban, RotateCcw, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/ui";
import { ConfirmActionModal, useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";

/**
 * Menú de acciones para una membresía (acceso de un usuario a una empresa, o
 * al equipo admin): suspender/reactivar/eliminar. Compartido por
 * CompanyDetailPanel, UserDetailPanel y AdministradoresPanel — solo cambian
 * las funciones que llaman al backend y el texto ("acceso" vs "administrador").
 *
 * El rol (Usuario ↔ Admin) NO vive acá: es un `<Select>` aparte, al lado de
 * este menú (ver RoleSelect.jsx) — un cambio de dos valores no necesita
 * esconderse detrás de un menú de tres puntos.
 *
 * @param {"active"|"inactive"|"pending"} status
 * @param {Function} onDeactivate  - async (membershipId) => void
 * @param {Function} onReactivate  - async (membershipId) => void
 * @param {Function} onDelete      - async (membershipId) => void
 * @param {string} membershipId
 * @param {string} entityLabel     - "acceso" | "administrador" (para los textos de confirmación)
 * @param {boolean} disabled       - oculta las acciones (p. ej. es la fila del propio admin)
 */
const MembershipActions = ({ status, onDeactivate, onReactivate, onDelete, membershipId, entityLabel = "acceso", disabled = false }) => {
  const toast = useToast();
  const [confirm, setConfirm] = useState(null); // 'deactivate' | 'reactivate' | 'delete' | null
  const { run: lock, busy: isSubmitting } = useInFlight();

  if (disabled) return <span style={{ fontSize: "0.75rem", color: "var(--clr-text-muted)" }}>Tú</span>;
  if (status === "pending") return null;

  const run = (action) => {
    return lock(async () => {
      try {
        if (action === "deactivate") await onDeactivate(membershipId);
        if (action === "reactivate") await onReactivate(membershipId);
        if (action === "delete") await onDelete(membershipId);
        setConfirm(null);
      } catch (err) {
        toast.error(err.message || "No pudimos completar la acción.");
      }
    }, "submit");
  };

  const items = [
    status === "active"
      ? { label: "Suspender", icon: <Ban size={15} />, danger: true, onClick: () => setConfirm("deactivate") }
      : { label: "Reactivar", icon: <RotateCcw size={15} />, onClick: () => setConfirm("reactivate") },
    { label: "Eliminar", icon: <Trash2 size={15} />, danger: true, onClick: () => setConfirm("delete") },
  ];

  const confirmCopy = {
    deactivate: {
      title: `Suspender ${entityLabel}`,
      level: 1,
      description: `Esta persona no podrá entrar hasta que reactives su ${entityLabel}. Puedes revertirlo en cualquier momento.`,
      confirmLabel: "Suspender",
      tone: "danger",
    },
    reactivate: {
      title: `Reactivar ${entityLabel}`,
      level: 1,
      description: "Esta persona podrá volver a entrar.",
      confirmLabel: "Reactivar",
      tone: "default",
    },
    delete: {
      title: `Eliminar ${entityLabel}`,
      level: 3,
      description: `A diferencia de suspender, esto no se puede deshacer: si necesita ${entityLabel} otra vez, hay que enviarle una invitación nueva.`,
      confirmLabel: "Eliminar",
      tone: "danger",
    },
  };

  return (
    <>
      <ActionMenu items={items} ariaLabel={`Acciones de ${entityLabel}`} />
      {confirm && (
        <ConfirmActionModal
          isOpen
          onClose={() => setConfirm(null)}
          onConfirm={() => run(confirm)}
          isSubmitting={isSubmitting}
          {...confirmCopy[confirm]}
        />
      )}
    </>
  );
};

export default MembershipActions;
