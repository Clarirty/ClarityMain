import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button, SlideOver } from "@/components/ui";
import InviteUserForm from "./InviteUserForm";

/**
 * Botón + panel deslizante para invitar un usuario, para lugares que NO
 * están ya dentro de otro SlideOver (ej. la pestaña Usuarios) — mismo
 * componente que usa el detalle de empresa/usuario para todo lo demás, en
 * vez de un Modal centrado aparte.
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

      <SlideOver isOpen={open} onClose={close} title="Invitar usuario">
        <InviteUserForm
          companies={companies}
          fixedOrganizationId={fixedOrganizationId}
          fixedEmail={fixedEmail}
          onCancel={close}
          onInvited={() => {
            onInvited?.();
          }}
        />
      </SlideOver>
    </>
  );
};

export default InviteUserDialog;
