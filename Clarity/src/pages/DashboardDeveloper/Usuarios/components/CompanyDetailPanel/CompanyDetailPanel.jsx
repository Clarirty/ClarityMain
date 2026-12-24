import React, { useEffect, useState } from "react";
import { ActionMenu, Badge, SlideOver, Tabs } from "@/components/ui";
import { Modal, useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "@/auth/clarityRole";
import InviteUserForm from "../InviteUserDialog/InviteUserForm";
import UploadEmployeesForm from "../UploadEmployeesDialog/UploadEmployeesForm";
import CompanyPositionsCard from "../CompanyPositionsCard/CompanyPositionsCard";
import CompanyCapacityModal from "../CompanyCapacityModal/CompanyCapacityModal";
import CompanyConfirmations from "./CompanyConfirmations";
import CompanyOverviewTab from "./CompanyOverviewTab";
import CompanyMembersTab from "./CompanyMembersTab";
import { useCargoEdit } from "../../hooks/useCargoEdit";
import {
  deleteCompany,
  getCompanyCourseCapacity,
  listCompanyInvitations,
  listCompanyMembers,
  listCompanyPositions,
  setAdminsTrain,
  setCompanyStatus,
} from "../../services/adminService";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT } from "@/features/people/status";
import "./CompanyDetailPanel.css";
import { formatDate } from "@/lib/formatDate";

/**
 * Panel deslizante con el detalle de una empresa en tres pestañas: Resumen, Cargos y Usuarios.
 * «Invitar usuario», «Cargar Excel» y el cupo de cursos se abren como diálogos sobre el panel.
 */
const CompanyDetailPanel = ({ organizationId, initialCompany, onClose, onChanged, onDeleted }) => {
  const canRunActions = canRunTeamActions(useAuth().user);
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [invitations, setInvitations] = useState(null);
  const [positions, setPositions] = useState(null);
  const [capacity, setCapacity] = useState(null);
  const [company, setCompany] = useState(initialCompany);
  const [tab, setTab] = useState("resumen");
  const [dialog, setDialog] = useState(null); // 'invite' | 'upload' | 'capacity' | 'delete' | 'deactivate'
  const flight = useInFlight();
  const { run, isBusy } = flight;

  // Si cambia la empresa (el panel se reutiliza al elegir otra fila mientras ya está abierto) hay que
  // volver a "cargando": se ajusta durante el render, no dentro de un efecto.
  const [loadedOrgId, setLoadedOrgId] = useState(organizationId);
  if (loadedOrgId !== organizationId) {
    setLoadedOrgId(organizationId);
    setMembers(null);
    setInvitations(null);
    setPositions(null);
    setCapacity(null);
    setCompany(initialCompany);
    setTab("resumen");
    setDialog(null);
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

  const loadPositions = React.useCallback(() => {
    listCompanyPositions(organizationId).then(setPositions).catch(() => setPositions([]));
  }, [organizationId]);

  useEffect(() => {
    load();
    loadPositions();
    // Sin cupo el resumen sigue sirviendo: la cifra queda en «—».
    getCompanyCourseCapacity(organizationId).then(setCapacity).catch(() => setCapacity(null));
  }, [load, loadPositions, organizationId]);

  const refresh = () => {
    load();
    onChanged?.();
  };
  const cargo = useCargoEdit(organizationId, flight, refresh);
  const closeDialog = () => setDialog(null);

  const changeCompanyStatus = async () => {
    const next = company.status === "active" ? "inactive" : "active";
    try {
      await setCompanyStatus(organizationId, next);
      setCompany((c) => ({ ...c, status: next }));
      closeDialog();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || "No pudimos actualizar el estado.");
    }
  };
  const toggleCompanyStatus = () => run(changeCompanyStatus, "status");

  const changeAdminsTrain = async (enabled) => {
    try {
      await setAdminsTrain(organizationId, enabled);
      setCompany((c) => ({ ...c, adminsTrain: enabled }));
    } catch (err) {
      toast.error(err.message || "No pudimos guardar el cambio.");
    }
  };

  const removeCompany = async () => {
    try {
      await deleteCompany(organizationId);
      onDeleted?.(organizationId);
      toast.success(`Se eliminó ${company.name}.`);
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(err.message || "No pudimos eliminar la empresa.");
    }
  };

  const menu = [
    ...(canRunActions ? [{ label: company.status === "active" ? "Marcar como inactiva" : "Marcar como activa", onClick: () => (company.status === "active" ? setDialog("deactivate") : toggleCompanyStatus()) }] : []),
    { label: "Cambiar cupo de cursos", onClick: () => capacity && setDialog("capacity"), disabled: !capacity },
    { label: "Eliminar empresa", danger: true, onClick: () => setDialog("delete") },
  ];
  const tabs = [
    { id: "resumen", label: "Resumen" },
    { id: "cargos", label: "Cargos", count: positions?.length },
    { id: "usuarios", label: "Usuarios", count: members?.length },
  ];

  return (
    <SlideOver
      isOpen
      onClose={onClose}
      size="lg"
      title={company.name}
      description={`Empresa desde ${formatDate(company.createdAt)}`}
      badge={<Badge variant={COMPANY_STATUS_VARIANT[company.status]}>{COMPANY_STATUS_LABEL[company.status]}</Badge>}
      actions={<ActionMenu items={menu} ariaLabel="Cambiar estado de la empresa" />}
      toolbar={<Tabs variant="line" ariaLabel="Secciones de la empresa" tabs={tabs} activeTab={tab} onChange={setTab} />}
    >
      {tab === "resumen" && (
        <CompanyOverviewTab
          organizationId={organizationId}
          company={company}
          members={members}
          positions={positions}
          capacity={capacity}
          onExpandCapacity={() => setDialog("capacity")}
          onToggleAdminsTrain={(event) => { const enabled = event.target.checked; run(() => changeAdminsTrain(enabled), "admins-train"); }}
        />
      )}
      {tab === "cargos" && <CompanyPositionsCard organizationId={organizationId} positions={positions} members={members} onChanged={loadPositions} />}
      {tab === "usuarios" && (
        <CompanyMembersTab
          organizationId={organizationId}
          members={members}
          invitations={invitations}
          positions={positions}
          cargo={cargo}
          onInvite={() => setDialog("invite")}
          onUpload={() => setDialog("upload")}
          refresh={refresh}
        />
      )}

      <Modal isOpen={dialog === "invite"} onClose={closeDialog} title="Invitar usuario" size="sm">
        <InviteUserForm fixedOrganizationId={organizationId} onCancel={closeDialog} onInvited={() => { refresh(); closeDialog(); }} />
      </Modal>

      <Modal isOpen={dialog === "upload"} onClose={closeDialog} title="Cargar personas desde Excel" size="lg">
        <UploadEmployeesForm organizationId={organizationId} onCancel={closeDialog} onUploaded={refresh} />
      </Modal>

      {dialog === "capacity" && capacity && (
        <CompanyCapacityModal capacity={capacity} onClose={closeDialog} onSaved={(limit) => { setCapacity((current) => ({ ...current, limit })); closeDialog(); }} />
      )}

      <CompanyConfirmations
        companyName={company.name}
        confirmDeactivate={dialog === "deactivate"}
        onCancelDeactivate={closeDialog}
        onDeactivate={toggleCompanyStatus}
        isDeactivating={isBusy("status")}
        showDelete={dialog === "delete"}
        onCancelDelete={closeDialog}
        onDelete={() => run(removeCompany, "delete")}
        isDeleting={isBusy("delete")}
      />
    </SlideOver>
  );
};

export default CompanyDetailPanel;
