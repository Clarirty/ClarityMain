import React from "react";
import { Mail } from "lucide-react";
import { ActionMenu, Avatar, Badge, InlineEmpty, PanelSection } from "@/components/ui";
import { Spinner, useConfirm, useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import { revokeInvitation } from "../../services/adminService";
import { formatDate } from "@/lib/formatDate";


/** Invitaciones pendientes de una empresa (null = cargando), con la opción de revocarlas. */
const PendingInvitationsSection = ({ organizationId, invitations, onChanged }) => {
  const toast = useToast();
  const { run } = useInFlight();
  const { confirm, confirmDialog } = useConfirm();

  const revoke = async (invitation) => {
    const ok = await confirm({
      title: "Revocar invitación",
      level: 3,
      description: `El enlace que recibió ${invitation.email} dejará de funcionar. Si después quieres darle acceso, tendrás que enviarle una invitación nueva.`,
      confirmLabel: "Revocar",
      tone: "danger",
    });
    if (!ok) return;
    await run(
      () =>
        revokeInvitation(organizationId, invitation.id)
          .then(onChanged)
          .catch((err) => toast.error(err.message || "No pudimos revocar la invitación.")),
      `revoke-${invitation.id}`
    );
  };

  return (
    <>
    <PanelSection title={`Invitaciones pendientes${invitations && invitations.length > 0 ? ` (${invitations.length})` : ""}`}>
      {invitations === null ? (
        <div className="company-section-loading">
          <Spinner />
        </div>
      ) : invitations.length === 0 ? (
        <InlineEmpty icon={<Mail size={14} />}>No hay invitaciones pendientes.</InlineEmpty>
      ) : (
        <div className="company-member-list">
          {invitations.map((invitation) => (
            <div className="company-member-row" key={invitation.id}>
              <Avatar name={invitation.email} size="sm" />
              <div className="company-member-info">
                <p className="company-member-name">{invitation.email}</p>
                <p className="company-member-sub">
                  {invitation.status === "expired" ? "Venció el" : "Expira el"} {formatDate(invitation.expiresAt)}
                </p>
              </div>
              <div className="company-member-meta">
                {invitation.status === "expired" && <Badge variant="warning">Vencida</Badge>}
                <ActionMenu
                  items={[
                    {
                      label: "Revocar invitación",
                      danger: true,
                      onClick: () => revoke(invitation),
                    },
                  ]}
                  ariaLabel={`Acciones para la invitación de ${invitation.email}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </PanelSection>
    {confirmDialog}
    </>
  );
};

export default PendingInvitationsSection;
