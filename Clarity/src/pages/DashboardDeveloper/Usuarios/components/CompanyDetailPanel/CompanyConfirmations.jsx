import React from "react";
import { ConfirmActionModal } from "@/components/feedback";

/** Confirmaciones de la empresa: marcarla inactiva (se puede revertir) y eliminarla (hay que escribir su nombre). */
const CompanyConfirmations = ({ companyName, confirmDeactivate, onCancelDeactivate, onDeactivate, isDeactivating, showDelete, onCancelDelete, onDelete, isDeleting }) => (
  <>
    <ConfirmActionModal
      isOpen={confirmDeactivate}
      onClose={onCancelDeactivate}
      onConfirm={onDeactivate}
      title="Marcar empresa inactiva"
      level={1}
      consequences={["Sus personas no podrán entrar a la plataforma.", "Los datos se conservan y puedes reactivarla."]}
      confirmLabel="Marcar inactiva"
      isSubmitting={isDeactivating}
    />
    <ConfirmActionModal
      isOpen={showDelete}
      onClose={onCancelDelete}
      onConfirm={onDelete}
      title={`Eliminar ${companyName}`}
      level={3}
      consequences={[
        "Se borra la organización de WorkOS con sus usuarios, invitaciones, cargos y registros de empleados.",
        "Los tickets ya creados no se borran, pero dejan de estar vinculados a esta empresa.",
        "No se puede deshacer. Para pausar el acceso, márcala inactiva.",
      ]}
      requireText={companyName}
      confirmLabel="Eliminar empresa"
      tone="danger"
      isSubmitting={isDeleting}
    />
  </>
);

export default CompanyConfirmations;
