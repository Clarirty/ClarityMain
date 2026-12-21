import React, { useMemo, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { ActionMenu, Badge, Card, DataTable, DataToolbar, EmptyState } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { useConfirm, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "../../../clarityRole";
import InviteAdminDialog from "../InviteAdminDialog/InviteAdminDialog";
import MembershipActions from "../MembershipActions/MembershipActions";
import { deleteAdminAccess, reactivateAdminAccess, revokeAdminAccess, revokeAdminInvitation } from "../../services/adminService";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_OPTIONS, ACCESS_STATUS_VARIANT } from "@/features/people/status";
import "./AdministradoresPanel.css";
import { formatDate } from "@/lib/formatDate";


/**
 * Equipo admin de Clarity Learning (miembros de la Organization interna de
 * WorkOS) + sus invitaciones pendientes. Puerto de ClarityAuth/app/(admin)/admins/page.tsx.
 * Mismas dos protecciones del backend: nadie se revoca a sí mismo, no se
 * puede dejar el panel sin ningún admin (el backend las hace cumplir; acá
 * solo se oculta el botón en la fila propia).
 *
 * Mismo patrón de barra de herramientas (buscador + filtro + botón) que
 * EmpresasTable/UsuariosTable, sin un encabezado de tarjeta repitiendo
 * "Administradores" — ya lo dice la pestaña. La lista de invitaciones
 * pendientes sí mantiene su título: es una segunda tabla, no una repetición.
 */
const AdministradoresPanel = ({ admins, invitations, currentUserId, canRunActions = true, onRefresh }) => {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const { confirm, confirmDialog } = useConfirm();

  const revokeInvitation = async (invitation) => {
    const ok = await confirm({
      title: "Revocar invitación",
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

  return (
    <div className="data-tab">
      <DataToolbar>
        <Input
          iconLeft={<ShieldCheck size={16} />}
          placeholder="Buscar por nombre o correo…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          fullWidth
        />
        <Select placeholder="Todos los estados" value={statusFilter} onChange={setStatusFilter} options={ACCESS_STATUS_OPTIONS} />
        {canRunActions && <InviteAdminDialog onInvited={onRefresh} />}
      </DataToolbar>

      <Card padding="none">
        {filteredAdmins.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={28} />}
            title={admins.length === 0 ? "Sin administradores adicionales" : "Sin resultados"}
            description={
              admins.length === 0
                ? "Invita a otra persona del equipo de Clarity Learning para que administre este panel."
                : "Intenta con otro nombre, correo o filtro."
            }
          />
        ) : (
          <DataTable>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {filteredAdmins.map((admin) => (
                  <tr key={admin.membershipId}>
                    <td className="col-name">{admin.name}</td>
                    <td className="col-muted">{admin.email}</td>
                    <td>
                      <Badge variant={ACCESS_STATUS_VARIANT[admin.status]}>{ACCESS_STATUS_LABEL[admin.status]}</Badge>
                    </td>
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
              </tbody>
          </DataTable>
        )}
      </Card>

      <Card padding="none">
        <div className="admins-section-header">
          <h4>Invitaciones pendientes{invitations.length > 0 ? ` (${invitations.length})` : ""}</h4>
        </div>

        {invitations.length === 0 ? (
          <EmptyState icon={<Mail size={28} />} title="No hay invitaciones pendientes" />
        ) : (
          <DataTable>
              <thead>
                <tr>
                  <th>Correo</th>
                  <th>Expira</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {invitations.map((invitation) => (
                  <tr key={invitation.id}>
                    <td className="col-name">{invitation.email}</td>
                    <td className="col-muted">{formatDate(invitation.expiresAt)}</td>
                    <td>{invitation.status === "expired" && <Badge variant="warning">Vencida</Badge>}</td>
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
