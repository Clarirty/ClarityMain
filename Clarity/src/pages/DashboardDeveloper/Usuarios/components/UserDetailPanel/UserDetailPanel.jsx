import React, { useEffect, useState } from "react";
import { Building2, Trash2, UserPlus } from "lucide-react";
import { Avatar, Badge, Button, InlineEmpty, PanelSection, SlideOver } from "@/components/ui";
import { ConfirmActionModal, Spinner, useToast } from "@/components/feedback";
import InviteUserForm from "../InviteUserDialog/InviteUserForm";
import MembershipActions from "../MembershipActions/MembershipActions";
import PanelBackLink from "../PanelBackLink/PanelBackLink";
import RoleSelect from "../RoleSelect/RoleSelect";
import {
  deactivateMembership,
  deleteMembership,
  deleteUserAccount,
  getUser,
  reactivateMembership,
  updateMembershipRole,
} from "../../services/adminService";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT, displayName } from "@/features/people/status";
import "./UserDetailPanel.css";
import { formatDate } from "@/lib/formatDate";
import { useInFlight } from "@/hooks/useInFlight";


/**
 * Panel deslizante con el detalle de un usuario: resumen + empresas a las
 * que pertenece, con acciones de membresía y la opción de agregarlo a otra
 * empresa. Puerto de ClarityAuth/components/users/user-detail-panel.tsx.
 *
 * "Agregar a otra empresa" cambia el panel a esa vista (con un botón
 * "Volver") en vez de abrir un Modal encima, igual que en CompanyDetailPanel.
 */
const UserDetailPanel = ({ userId, initialUser, companies, onClose, onChanged }) => {
  const toast = useToast();
  const [user, setUser] = useState(undefined); // undefined = cargando, null = no encontrado
  const [view, setView] = useState("detail"); // 'detail' | 'invite'
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { run: lock, busy: isDeleting } = useInFlight();

  // Si cambia el usuario (el panel se reutiliza al elegir otra fila
  // mientras ya está abierto) hay que volver a "cargando" — se ajusta acá,
  // durante el render, no dentro del efecto.
  const [loadedUserId, setLoadedUserId] = useState(userId);
  if (loadedUserId !== userId) {
    setLoadedUserId(userId);
    setUser(undefined);
    setView("detail");
  }

  const load = React.useCallback(() => {
    getUser(userId)
      .then(setUser)
      .catch(() => setUser(null));
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = () => {
    load();
    onChanged?.();
  };

  const name = user ? displayName(user) : displayName(initialUser);
  const email = user?.email ?? initialUser.email;
  const createdAt = user?.createdAt ?? initialUser.createdAt;
  const companiesNotJoined = user ? companies.filter((c) => !user.memberships.some((m) => m.organizationId === c.id)) : [];

  // Un solo borrado a la vez: un doble clic en confirmar no manda dos peticiones.
  const handleDeleteAccount = () => lock(async () => {
    try {
      await deleteUserAccount(userId);
      toast.success(`Se eliminó la cuenta de ${name}.`);
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(err.message || "No pudimos eliminar la cuenta.");
    }
  }, "delete");

  if (view === "invite") {
    return (
      <SlideOver isOpen onClose={onClose} title="Agregar a otra empresa" description={email}>
        <PanelBackLink name={name} onClick={() => setView("detail")} />
        <InviteUserForm
          companies={companiesNotJoined}
          fixedEmail={email}
          onCancel={() => setView("detail")}
          onInvited={() => {
            refresh();
            setView("detail");
          }}
        />
      </SlideOver>
    );
  }

  return (
    <SlideOver isOpen onClose={onClose} title={name} description={`Miembro desde ${formatDate(createdAt)}`}>
      <PanelSection>
        <div className="user-summary-row">
          <Avatar name={name} size="md" />
          <div>
            <p className="user-summary-name">{name}</p>
            <p className="user-summary-email">{email}</p>
          </div>
          <Button
            variant="danger"
            size="sm"
            iconLeft={<Trash2 size={16} />}
            onClick={() => setShowDeleteConfirm(true)}
            style={{ marginLeft: "auto" }}
          >
            Eliminar cuenta
          </Button>
        </div>
      </PanelSection>

      <PanelSection
        title={`Empresas${user && user.memberships.length > 0 ? ` (${user.memberships.length})` : ""}`}
        actions={
          companiesNotJoined.length > 0 && (
            <Button variant="secondary" size="sm" iconLeft={<UserPlus size={16} />} onClick={() => setView("invite")}>
              Agregar a otra empresa
            </Button>
          )
        }
      >
        {user === undefined ? (
          <div className="user-memberships-loading">
            <Spinner />
          </div>
        ) : user === null ? (
          <p className="user-memberships-error">No pudimos encontrar este usuario.</p>
        ) : user.memberships.length === 0 ? (
          <InlineEmpty icon={<Building2 size={14} />}>Este usuario todavía no pertenece a ninguna empresa.</InlineEmpty>
        ) : (
          <div className="user-membership-list">
            {user.memberships.map((membership) => (
              <div className="user-membership-row" key={membership.organizationId}>
                <div className="user-membership-info">
                  <p className="user-membership-name">{membership.organizationName}</p>
                </div>
                <div className="user-membership-meta">
                  {membership.membershipId && (
                    <RoleSelect
                      roleSlug={membership.roleSlug}
                      onChange={(roleSlug) => updateMembershipRole(membership.organizationId, membership.membershipId, roleSlug).then(refresh)}
                    />
                  )}
                  <Badge variant={ACCESS_STATUS_VARIANT[membership.status]}>{ACCESS_STATUS_LABEL[membership.status]}</Badge>
                  {membership.membershipId && (
                    <MembershipActions
                      status={membership.status}
                      membershipId={membership.membershipId}
                      entityLabel="acceso"
                      onDeactivate={(id) => deactivateMembership(membership.organizationId, id).then(refresh)}
                      onReactivate={(id) => reactivateMembership(membership.organizationId, id).then(refresh)}
                      onDelete={(id) => deleteMembership(membership.organizationId, id).then(refresh)}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <ConfirmActionModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteAccount}
        title={`Eliminar la cuenta de ${name}`}
        description="Esto borra a la persona por completo: su cuenta de WorkOS, su pertenencia a todas las empresas, su perfil y todo lo suyo, incluidos sus exámenes diagnósticos con resultados, sus cursos inscritos, sus objetivos de aprendizaje, sus tickets y sus borradores de cursos. Lo que creó para otras personas o para la empresa se conserva sin su nombre. Esta acción no se puede deshacer."
        confirmLabel="Eliminar cuenta"
        tone="danger"
        isSubmitting={isDeleting}
      />
    </SlideOver>
  );
};

export default UserDetailPanel;
