import React, { useMemo, useState } from "react";
import { Mail, Search, ShieldCheck } from "lucide-react";
import { ActionMenu, Avatar, Badge, Card, DataTable, DataToolbar, EmptyState } from "@/components/ui";
import { Input } from "@/components/form";
import { useConfirm, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "@/auth/clarityRole";
import StatusPills from "../StatusPills/StatusPills";
import InviteAdminDialog from "../InviteAdminDialog/InviteAdminDialog";
import MembershipActions from "../MembershipActions/MembershipActions";
import { deleteAdminAccess, reactivateAdminAccess, revokeAdminAccess, revokeAdminInvitation } from "../../services/adminService";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT } from "@/features/people/status";
import { formatDate } from "@/lib/formatDate";


/**
 * Equipo admin de Clarity Learning (miembros de la Organization interna de
 * WorkOS) + sus invitaciones pendientes. Puerto de ClarityAuth/app/(admin)/admins/page.tsx.
 * Mismas dos protecciones del backend: nadie se revoca a sí mismo, no se
 * puede dejar el panel sin ningún admin (el backend las hace cumplir; acá
 * solo se oculta el botón en la fila propia).
 *
 * Administradores e invitaciones pendientes se leen en una sola tabla, con la búsqueda y el estado arriba.
 */
const AdministradoresPanel = ({ admins, invitations, currentUserId, canRunActions = true, onRefresh }) => {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const { confirm, confirmDialog } = useConfirm();

  const revokeInvitation = async (invitation) => {
    const ok = await confirm({
      title: "Revocar invitación",
      level: 3,
      description: `El enlace que recibió ${invitation.email} para unirse al equipo de Clarity dejará de funcionar.`,
      confirmLabel: "Revocar",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await revokeAdminInvitation(invitation.id);
      await onRefresh();
    } catch (err) {
      toast.error(err.message || "No pudimos revocar la invitación.");
    }
  };

  const filteredAdmins = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return admins.filter((admin) => {
      const matchesQuery =
        !normalized || admin.name.toLowerCase().includes(normalized) || admin.email.toLowerCase().includes(normalized);
      const matchesStatus = !statusFilter || admin.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [admins, query, statusFilter]);

  // Las invitaciones van en la misma tabla, debajo: se buscan por correo y cuentan como «Pendiente».
  const filteredInvitations = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (statusFilter && statusFilter !== "pending") return [];
    return invitations.filter((invitation) => !normalized || invitation.email.toLowerCase().includes(normalized));
  }, [invitations, query, statusFilter]);
  const isEmpty = filteredAdmins.length === 0 && filteredInvitations.length === 0;

  return (
    <div className="data-tab">
      <DataToolbar>
        <Input
          size="sm"
          iconLeft={<Search size={16} aria-hidden="true" />}
          placeholder="Buscar administrador"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          fullWidth
        />
        <StatusPills label="Estado del administrador" value={statusFilter} onChange={setStatusFilter} />
        {canRunActions && <InviteAdminDialog onInvited={onRefresh} />}
      </DataToolbar>

      <Card padding="none">
        {isEmpty ? (
          <EmptyState
            icon={<ShieldCheck size={28} />}
            title={admins.length === 0 && invitations.length === 0 ? "Sin administradores adicionales" : "Sin resultados"}
            description={
              admins.length === 0 && invitations.length === 0
                ? "Invita a otra persona del equipo de Clarity Learning para que administre este panel."
                : "Intenta con otro nombre, correo o filtro."
            }
          />
        ) : (
          <DataTable>
              <thead>
                <tr>
                  <th>Administrador</th>
                  <th>Estado</th>
                  <th>Expira</th>
                  <th className="col-actions">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdmins.map((admin) => (
                  <tr key={admin.membershipId}>
                    <td>
                      <div className="data-table__name-cell">
                        <Avatar name={admin.name} size="sm" />
                        <div>
                          <div className="col-name">{admin.name}</div>
                          <div className="col-sub">{admin.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge variant={ACCESS_STATUS_VARIANT[admin.status]}>{ACCESS_STATUS_LABEL[admin.status]}</Badge>
                    </td>
                    <td className="col-muted">—</td>
                    <td className="col-actions">
                      <MembershipActions
                        status={admin.status}
                        membershipId={admin.membershipId}
                        entityLabel="administrador"
                        disabled={admin.status === "active" && admin.userId === currentUserId}
                        onDeactivate={(id) => revokeAdminAccess(id, admin.userId).then(onRefresh)}
                        onReactivate={(id) => reactivateAdminAccess(id).then(onRefresh)}
                        onDelete={(id) => deleteAdminAccess(id, admin.userId).then(onRefresh)}
                      />
                    </td>
                  </tr>
                ))}
                {filteredInvitations.map((invitation) => (
                  <tr key={invitation.id}>
                    <td>
                      <div className="data-table__name-cell">
                        <Avatar name={invitation.email} size="sm" />
                        <div className="col-name">{invitation.email}</div>
                      </div>
                    </td>
                    <td>
                      <Badge variant="warning"><Mail aria-hidden="true" />{invitation.status === "expired" ? "Invitación vencida" : "Invitación pendiente"}</Badge>
                    </td>
                    <td className="col-muted">{formatDate(invitation.expiresAt)}</td>
                    <td className="col-actions">
                      <ActionMenu
                        items={[
                          {
                            label: "Revocar invitación",
                            danger: true,
                            onClick: () => revokeInvitation(invitation),
                          },
                        ]}
                        ariaLabel={`Acciones para la invitación de ${invitation.email}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
          </DataTable>
        )}
      </Card>
      {confirmDialog}
    </div>
  );
};

/** Wrapper que resuelve `currentUserId` desde la sesión, para que el padre no tenga que saberlo. */
const AdministradoresPanelContainer = (props) => {
  const { user } = useAuth();
  return <AdministradoresPanel {...props} currentUserId={user?.workosUserId} canRunActions={canRunTeamActions(user)} />;
};

export default AdministradoresPanelContainer;
