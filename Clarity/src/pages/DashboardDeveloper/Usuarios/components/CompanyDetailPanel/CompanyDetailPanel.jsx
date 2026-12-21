import React, { useEffect, useState } from "react";
import { Pencil, Settings2, Upload, UserPlus, Users as UsersIcon } from "lucide-react";
import { ActionMenu, Avatar, Badge, Button, InlineEmpty, PanelSection, SlideOver } from "@/components/ui";
import { Select, Switch } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "../../../clarityRole";
import { ConfirmActionModal, Spinner, useToast } from "@/components/feedback";
import InviteUserForm from "../InviteUserDialog/InviteUserForm";
import UploadEmployeesForm from "../UploadEmployeesDialog/UploadEmployeesForm";
import MembershipActions from "../MembershipActions/MembershipActions";
import RoleSelect from "../RoleSelect/RoleSelect";
import CompanyPositionsCard from "../CompanyPositionsCard/CompanyPositionsCard";
import CompanyContextCard from "../CompanyContextCard/CompanyContextCard";
import PanelBackLink from "../PanelBackLink/PanelBackLink";
import CompanyCourseCapacityView from "../CompanyCourseCapacityView/CompanyCourseCapacityView";
import PendingInvitationsSection from "../PendingInvitationsSection/PendingInvitationsSection";
import {
  deactivateMembership,
  deleteCompany,
  listCompanyInvitations,
  listCompanyMembers,
  listCompanyPositions,
  reactivateMembership,
  deleteMembership,
  setAdminsTrain,
  setCompanyStatus,
  updateEmployeeCargo,
  updateMembershipRole,
} from "../../services/adminService";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT, COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT } from "@/features/people/status";
import "./CompanyDetailPanel.css";
import { formatDate } from "@/lib/formatDate";


/**
 * Panel deslizante con el detalle de una empresa: info básica, miembros
 * (invitar/cargar Excel/suspender/reactivar/eliminar) e invitaciones
 * pendientes (revocar). Puerto de ClarityAuth/components/companies/company-detail-panel.tsx.
 *
 * "Invitar usuario" y "Cargar Excel" no abren un Modal encima del panel:
 * cambian el contenido del panel a esa vista (con un botón "Volver"), para
 * no apilar dos superficies flotantes. La lista de miembros usa un layout
 * de lista compacta (no tabla de columnas) para que siga siendo legible con
 * pocas o muchas filas.
 */
const CompanyDetailPanel = ({ organizationId, initialCompany, onClose, onChanged }) => {
  const canRunActions = canRunTeamActions(useAuth().user);
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [invitations, setInvitations] = useState(null);
  const [company, setCompany] = useState(initialCompany);
  const [view, setView] = useState("detail"); // 'detail' | 'invite' | 'upload'
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { run, isBusy } = useInFlight();
  const isDeleting = isBusy("delete");

  // Edición inline del cargo registrado (employee_records) — distinta del
  // catálogo de cargos de la empresa (CompanyPositionsCard): esto corrige el
  // dato puntual de UNA persona, típicamente para resolver un conflicto de
  // cargo del lado de la empresa (ver identityService.reconcileCargoStatus).
  const [positions, setPositions] = useState(null);
  const [editingCargoEmail, setEditingCargoEmail] = useState(null);
  const [cargoDraft, setCargoDraft] = useState("");
  const isSavingCargo = isBusy("cargo");

  // Si cambia la empresa (el panel se reutiliza, no se remonta, al elegir
  // otra fila mientras ya está abierto) hay que volver a "cargando" — se
  // ajusta acá, durante el render, no dentro del efecto: es el patrón que
  // React recomienda para "sincronizar estado con una prop que cambió".
  const [loadedOrgId, setLoadedOrgId] = useState(organizationId);
  if (loadedOrgId !== organizationId) {
    setLoadedOrgId(organizationId);
    setMembers(null);
    setInvitations(null);
    setCompany(initialCompany);
    setView("detail");
  }

  const load = React.useCallback(() => {
    Promise.all([listCompanyMembers(organizationId), listCompanyInvitations(organizationId)])
      .then(([m, i]) => {
        setMembers(m);
        setInvitations(i);
      })
      .catch(() => {
        setMembers([]);
        setInvitations([]);
      });
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = () => {
    load();
    onChanged?.();
  };

  const toggleCompanyStatus = () => run(changeCompanyStatus, "status");

  const changeCompanyStatus = async () => {
    const next = company.status === "active" ? "inactive" : "active";
    try {
      await setCompanyStatus(organizationId, next);
      setCompany((c) => ({ ...c, status: next }));
      onChanged?.();
    } catch (err) {
      toast.error(err.message || "No pudimos actualizar el estado.");
    }
  };

  const toggleAdminsTrain = (event) => run(() => changeAdminsTrain(event.target.checked), "admins-train");

  const changeAdminsTrain = async (enabled) => {
    try {
      await setAdminsTrain(organizationId, enabled);
      setCompany((c) => ({ ...c, adminsTrain: enabled }));
    } catch (err) {
      toast.error(err.message || "No pudimos guardar el cambio.");
    }
  };

  const startEditCargo = (member) => {
    if (positions === null) {
      listCompanyPositions(organizationId)
        .then(setPositions)
        .catch(() => setPositions([]));
    }
    setEditingCargoEmail(member.email);
    setCargoDraft(member.cargo ?? "");
  };

  const handleSaveCargo = () => {
    if (!cargoDraft) {
      toast.error("Elige un cargo.");
      return undefined;
    }
    return run(saveCargo, "cargo");
  };

  const saveCargo = async () => {
    try {
      await updateEmployeeCargo(organizationId, editingCargoEmail, cargoDraft);
      toast.success("Cargo actualizado. Si había un conflicto, se resuelve solo la próxima vez que la persona entre.");
      setEditingCargoEmail(null);
      refresh();
    } catch (err) {
      toast.error(err.message || "No pudimos actualizar el cargo.");
    }
  };

  const handleDeleteCompany = () => run(removeCompany, "delete");

  const removeCompany = async () => {
    try {
      await deleteCompany(organizationId);
      toast.success(`Se eliminó ${company.name}.`);
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(err.message || "No pudimos eliminar la empresa.");
    }
  };

  if (view === "invite") {
    return (
      <SlideOver isOpen onClose={onClose} title="Invitar usuario" description={company.name}>
        <PanelBackLink name={company.name} onClick={() => setView("detail")} />
        <InviteUserForm
          fixedOrganizationId={organizationId}
          onCancel={() => setView("detail")}
          onInvited={() => {
            refresh();
            setView("detail");
          }}
        />
      </SlideOver>
    );
  }

  if (view === "upload") {
    return (
      <SlideOver isOpen onClose={onClose} title="Cargar Excel" description={company.name}>
        <PanelBackLink name={company.name} onClick={() => setView("detail")} />
        <UploadEmployeesForm organizationId={organizationId} onCancel={() => setView("detail")} onUploaded={refresh} />
      </SlideOver>
    );
  }

  if (view === "company-settings") {
    return <CompanyCourseCapacityView organizationId={organizationId} companyName={company.name} onBack={() => setView("detail")} onClose={onClose} />;
  }

  return (
    <SlideOver isOpen onClose={onClose} title={company.name} description={`Empresa desde ${formatDate(company.createdAt)}`}>
      <PanelSection>
        <div className="company-info-list">
          <div className="company-info-row">
            <span className="company-info-label">Correo del administrador</span>
            <span className="company-info-value">{company.adminEmail ?? "—"}</span>
          </div>
          <div className="company-info-row">
            <span className="company-info-label">Estado</span>
            <div className="company-info-value" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Badge variant={COMPANY_STATUS_VARIANT[company.status]}>{COMPANY_STATUS_LABEL[company.status]}</Badge>
              <ActionMenu
                items={[
                  ...(canRunActions ? [{ label: company.status === "active" ? "Marcar como inactiva" : "Marcar como activa", onClick: toggleCompanyStatus }] : []),
                  {
                    label: "Eliminar empresa",
                    danger: true,
                    onClick: () => setShowDeleteConfirm(true),
                  },
                ]}
                ariaLabel="Cambiar estado de la empresa"
              />
            </div>
          </div>
          <div className="company-info-row">
            <span className="company-info-label">Administradores también se capacitan</span>
            <div className="company-info-value">
              <Switch checked={Boolean(company.adminsTrain)} onChange={toggleAdminsTrain} />
            </div>
          </div>
          <div className="company-info-row">
            <span className="company-info-label">ID de organización</span>
            <span className="company-info-value company-info-value--mono">{organizationId}</span>
          </div>
        </div>
        <div className="company-panel-settings-action"><Button variant="ghost" size="sm" iconLeft={<Settings2 size={16} />} onClick={() => setView("company-settings")}>Configuración</Button></div>
      </PanelSection>

      <CompanyContextCard organizationId={organizationId} />

      <CompanyPositionsCard organizationId={organizationId} />

      <PanelSection
        title={`Usuarios${members && members.length > 0 ? ` (${members.length})` : ""}`}
        actions={
          <>
            <Button variant="secondary" size="sm" iconLeft={<Upload size={16} />} onClick={() => setView("upload")}>
              Cargar Excel
            </Button>
            <Button variant="secondary" size="sm" iconLeft={<UserPlus size={16} />} onClick={() => setView("invite")}>
              Invitar usuario
            </Button>
          </>
        }
      >
        {members === null ? (
          <div className="company-section-loading">
            <Spinner />
          </div>
        ) : members.length === 0 ? (
          <InlineEmpty icon={<UsersIcon size={14} />}>Todavía no hay usuarios en esta empresa.</InlineEmpty>
        ) : (
          <div className="company-member-list">
            {members.map((member) => (
              <div className="company-member-row" key={member.membershipId}>
                <Avatar name={member.name} size="sm" />
                <div className="company-member-info">
                  <p className="company-member-name">{member.name}</p>
                  <p className="company-member-email">{member.email}</p>

                  {editingCargoEmail === member.email ? (
                    <div className="company-member-cargo-edit">
                      <Select
                        placeholder={positions === null ? "Cargando cargos..." : "Seleccionar cargo"}
                        value={cargoDraft}
                        onChange={setCargoDraft}
                        options={(positions ?? []).map((p) => ({ value: p.name, label: p.name }))}
                        fullWidth
                      />
                      <div className="company-member-cargo-edit-actions">
                        <Button variant="ghost" size="sm" onClick={() => setEditingCargoEmail(null)} disabled={isSavingCargo}>
                          Cancelar
                        </Button>
                        <Button variant="primary" size="sm" onClick={handleSaveCargo} loading={isSavingCargo}>
                          Guardar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="company-member-sub">
                      <span className="company-member-sub-text">
                        {member.cedula ?? "—"} · {member.cargo ?? "—"}
                      </span>
                      <button
                        type="button"
                        className="company-member-cargo-edit-btn"
                        onClick={() => startEditCargo(member)}
                        aria-label={`Editar cargo de ${member.name}`}
                      >
                        <Pencil size={12} />
                      </button>
                      {member.cargoStatus === "mismatch" && (
                        <Badge variant="warning" className="company-member-cargo-badge">
                          Conflicto de cargo
                        </Badge>
                      )}
                    </p>
                  )}
                </div>
                <div className="company-member-meta">
                  <RoleSelect
                    roleSlug={member.roleSlug}
                    onChange={(roleSlug) => updateMembershipRole(organizationId, member.membershipId, roleSlug).then(refresh)}
                  />
                  <Badge variant={ACCESS_STATUS_VARIANT[member.status]}>{ACCESS_STATUS_LABEL[member.status]}</Badge>
                  <MembershipActions
                    status={member.status}
                    membershipId={member.membershipId}
                    entityLabel="acceso"
                    onDeactivate={(id) => deactivateMembership(organizationId, id).then(refresh)}
                    onReactivate={(id) => reactivateMembership(organizationId, id).then(refresh)}
                    onDelete={(id) => deleteMembership(organizationId, id).then(refresh)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <PendingInvitationsSection organizationId={organizationId} invitations={invitations} onChanged={refresh} />

      <ConfirmActionModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteCompany}
        title={`Eliminar ${company.name}`}
        description={`Esto borra la organización de WorkOS y todo lo asociado a esta empresa: usuarios, invitaciones, cargos y registros de empleados. Los tickets ya creados no se borran, pero dejan de estar vinculados a esta empresa. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar empresa"
        tone="danger"
        isSubmitting={isDeleting}
      />
    </SlideOver>
  );
};

export default CompanyDetailPanel;
