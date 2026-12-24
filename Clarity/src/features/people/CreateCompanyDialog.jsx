import React, { useState } from "react";
import { Plus } from "lucide-react";
import { Alert, Modal, useToast } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";

const COMPANY_COPY = {
  action: "Crear empresa",
  nameLabel: "Nombre de la empresa",
  namePlaceholder: "Fundación Santo Domingo",
  adminNameLabel: "Nombre del administrador",
  adminNamePlaceholder: "María Pérez",
  emailLabel: "Correo del administrador",
  emailPlaceholder: "admin@empresa.com",
  description:
    "Se enviará una invitación a este correo. La empresa queda inactiva y se activa sola cuando su responsable acepta la invitación.",
  inviteFailed:
    "La empresa se creó, pero no pudimos enviar la invitación. Elimínala y vuelve a crearla verificando el correo.",
};

/**
 * Crea una empresa (= Organization de WorkOS). Al crearla queda inactiva y
 * se manda una invitación al correo del responsable; la empresa se activa
 * sola cuando él la acepta.
 *
 * También sirve para crear proveedores de cursos: se le pasa `create` (la
 * llamada al backend) y `copy` (los textos) — el formulario es el mismo.
 * Opcionales en `copy`: `submit` (texto del botón de envío, si no es `action`) e `icon` (del botón que abre).
 */
const CreateCompanyDialog = ({ onCreated, create, copy = COMPANY_COPY }) => {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const { run: lock, busy: isSubmitting } = useInFlight();

  const close = () => {
    setOpen(false);
    setName("");
    setAdminName("");
    setAdminEmail("");
    setFieldErrors({});
    setError(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    return lock(async () => {
      try {
        const created = await create(copy.adminNameLabel ? { name, adminName, adminEmail } : { name, adminEmail });
        close();
        if (created.accessGranted) {
          toast.success(copy.accessGranted);
        } else if (created.invitationSent === false) {
          toast.warning(copy.inviteFailed);
        } else {
          toast.success("Invitación enviada.");
        }
        onCreated?.(created);
      } catch (err) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      }
    }, "submit");
  };

  return (
    <>
      <Button iconLeft={copy.icon ?? <Plus size={16} />} onClick={() => setOpen(true)}>
        {copy.action}
      </Button>

      <Modal isOpen={open} onClose={close} title={copy.action} size="sm">
        <form onSubmit={handleSubmit} className="modal-form">
          <Input
            label={copy.nameLabel}
            required
            autoFocus
            fullWidth
            placeholder={copy.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
          />
          {copy.adminNameLabel && (
            <Input
              label={copy.adminNameLabel}
              required
              fullWidth
              placeholder={copy.adminNamePlaceholder}
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              error={fieldErrors.adminName}
            />
          )}
          <Input
            label={copy.emailLabel}
            type="email"
            required
            fullWidth
            placeholder={copy.emailPlaceholder}
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            error={fieldErrors.adminEmail}
          />
          <p className="modal-form__hint">{copy.description}</p>
          {error && <Alert variant="danger">{error}</Alert>}

          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {copy.submit ?? copy.action}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default CreateCompanyDialog;
