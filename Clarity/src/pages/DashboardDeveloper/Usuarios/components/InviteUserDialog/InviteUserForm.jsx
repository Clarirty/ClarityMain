import React, { useState } from "react";
import { Alert } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { inviteUser, listCompanyOptions, listCompanyPositions } from "../../services/adminService";
import { useInFlight } from "@/hooks/useInFlight";

/**
 * Campos + envío del formulario de invitación, sin el contenedor (Modal o
 * vista dentro de un panel) para poder reusarlo en ambos.
 *
 * @param {{id:string,name:string}[]} [companies] - si no se pasa, se piden al montar
 * @param {string} [fixedOrganizationId] - oculta el selector de empresa
 * @param {string} [fixedEmail] - bloquea el campo de correo
 * @param {Function} onInvited - llamado con el correo tras enviar la invitación
 * @param {Function} [onCancel]
 */
const InviteUserForm = ({ companies: companiesProp, fixedOrganizationId, fixedEmail, onInvited, onCancel }) => {
  const [cedula, setCedula] = useState("");
  const [name, setName] = useState("");
  const [cargo, setCargo] = useState("");
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [organizationId, setOrganizationId] = useState(fixedOrganizationId ?? "");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const { run: lock, busy: isSubmitting } = useInFlight();

  const needsCompanyList = !fixedOrganizationId && !companiesProp;
  const [fetchedCompanies, setFetchedCompanies] = useState(null);
  const companies = companiesProp ?? fetchedCompanies ?? [];
  const loadingCompanies = needsCompanyList && fetchedCompanies === null;

  React.useEffect(() => {
    if (needsCompanyList && fetchedCompanies === null) {
      listCompanyOptions().then(setFetchedCompanies).catch(() => setFetchedCompanies([]));
    }
  }, [needsCompanyList, fetchedCompanies]);

  // El catálogo de cargos es por empresa (lo administra Clarity, no texto
  // libre — ver CompanyPositionsCard.jsx) — se vuelve a pedir cada vez que
  // cambia la empresa elegida, para el caso sin `fixedOrganizationId` donde
  // recién se sabe la empresa cuando la persona la elige del selector.
  // El reset de `positions`/`cargo` va en el render (no en el efecto): es el
  // patrón para "ajustar estado cuando cambió algo de lo que depende",
  // mismo criterio que ya usan CompanyDetailPanel/UserDetailPanel.
  const [positions, setPositions] = useState(null);
  const [loadedPositionsOrgId, setLoadedPositionsOrgId] = useState(organizationId);
  if (loadedPositionsOrgId !== organizationId) {
    setLoadedPositionsOrgId(organizationId);
    setPositions(null);
    setCargo("");
  }

  React.useEffect(() => {
    if (!organizationId) return;
    listCompanyPositions(organizationId).then(setPositions).catch(() => setPositions([]));
  }, [organizationId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});
    return lock(async () => {
      try {
        await inviteUser(organizationId, { cedula, name, cargo, email });
        setSuccess(`Se envió una invitación a ${email}`);
        setCedula("");
        setName("");
        setCargo("");
        setEmail(fixedEmail ?? "");
        onInvited?.();
      } catch (err) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      }
    }, "submit");
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ margin: 0, color: "var(--clr-text-muted)", fontSize: "0.85rem" }}>
        Se enviará un correo de invitación para unirse a la empresa seleccionada.
      </p>
      <Input label="Cédula" required autoFocus fullWidth maxLength={40} placeholder="1234567890" value={cedula} onChange={(e) => setCedula(e.target.value)} error={fieldErrors.cedula} />
      <Input label="Nombre" required fullWidth maxLength={200} placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} />
      {!fixedOrganizationId && (
        <Select
          label="Empresa"
          value={organizationId}
          onChange={setOrganizationId}
          placeholder={loadingCompanies ? "Cargando empresas..." : "Seleccionar empresa"}
          options={companies.map((c) => ({ value: c.id, label: c.name }))}
        />
      )}
      <Select
        label="Cargo"
        value={cargo}
        onChange={setCargo}
        placeholder={!organizationId ? "Elige una empresa primero" : positions === null ? "Cargando cargos..." : "Seleccionar cargo"}
        options={(positions ?? []).map((p) => ({ value: p.name, label: p.name }))}
        error={fieldErrors.cargo}
      />
      <Input
        label="Correo electrónico"
        type="email"
        required
        fullWidth
        readOnly={Boolean(fixedEmail)}
        placeholder="usuario@empresa.com"
        maxLength={320}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
      />
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
        )}
        <Button type="submit" loading={isSubmitting} disabled={(!fixedOrganizationId && !organizationId) || !cargo}>
          Enviar invitación
        </Button>
      </div>
    </form>
  );
};

export default InviteUserForm;
