import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import InviteUserForm from "./InviteUserForm";

/**
 * Botón + diálogo para invitar un usuario (pestaña Usuarios); el formulario es el
 * mismo que usan el detalle de empresa y el de usuario.
 *
 * @param {{id:string,name:string}[]} [companies] - si no se pasa, se piden al abrir
 * @param {string} [fixedOrganizationId] - oculta el selector de empresa
 * @param {string} [fixedEmail] - bloquea el campo de correo
 * @param {string} [triggerLabel]
 */
const InviteUserDialog = ({ companies, fixedOrganizationId, fixedEmail, triggerLabel = "Invitar usuario", size = "md", onInvited }) => {
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  return (
    <>
      {/* Sin `variant`: mismo botón primario que "Crear empresa" e "Invitar
          administrador", las otras dos acciones principales de este módulo. */}
      <Button size={size} iconLeft={<UserPlus size={16} />} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>

      <Modal isOpen={open} onClose={close} title="Invitar usuario" size="sm">
        <InviteUserForm
          companies={companies}
          fixedOrganizationId={fixedOrganizationId}
          fixedEmail={fixedEmail}
          onCancel={close}
          onInvited={() => {
            onInvited?.();
          }}
        />
      </Modal>
    </>
  );
};

export default InviteUserDialog;
