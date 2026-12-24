import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { Alert, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input } from "@/components/form";
import { inviteAdmin } from "../../services/adminService";
import { useInFlight } from "@/hooks/useInFlight";

/** Invitar a alguien al equipo admin de Clarity Learning (no a una empresa cliente). */
const InviteAdminDialog = ({ onInvited }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const { run: lock, busy: isSubmitting } = useInFlight();

  const close = () => {
    setOpen(false);
    setName("");
    setEmail("");
    setFieldErrors({});
    setError(null);
    setSuccess(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});
    return lock(async () => {
      try {
        await inviteAdmin({ name, email });
        setSuccess(`Se envió una invitación a ${email}`);
        setName("");
        setEmail("");
        onInvited?.();
      } catch (err) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      }
    }, "submit");
  };

  return (
    <>
      <Button iconLeft={<UserPlus size={16} />} onClick={() => setOpen(true)}>
        Invitar administrador
      </Button>

      <Modal isOpen={open} onClose={close} title="Invitar administrador" size="sm">
        <form onSubmit={handleSubmit} className="modal-form">
          <Input label="Nombre" required autoFocus fullWidth placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} />
          <Input label="Correo electrónico" type="email" required fullWidth placeholder="admin@clarity.com" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErrors.email} />
          <p className="modal-form__hint">Se enviará un correo de invitación para unirse al panel de Clarity Learning.</p>
          {error && <Alert variant="danger">{error}</Alert>}
          {success && <Alert variant="success">{success}</Alert>}

          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Enviar invitación
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default InviteAdminDialog;
