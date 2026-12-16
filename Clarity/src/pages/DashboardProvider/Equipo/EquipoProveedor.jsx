import React, { useCallback, useEffect, useState } from "react";
import { Mail, Trash2, UserMinus, Users } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { ConfirmActionModal, Spinner, useConfirm, useToast } from "@/components/feedback";
import { ActionMenu, Badge, Card, DataTable, EmptyState } from "@/components/ui";
import CreateCompanyDialog from "@/features/people/CreateCompanyDialog";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT } from "@/features/people/status";
import { inviteInstructor, listTeam, removeMember, revokeInvitation } from "./services/providerTeamService";

const INSTRUCTOR_COPY = {
  action: "Invitar profesor",
  nameLabel: "Nombre del profesor",
  namePlaceholder: "María Pérez",
  emailLabel: "Correo del profesor",
  emailPlaceholder: "profesor@corporacion.com",
  description:
    "Le enviaremos una invitación a este correo. Podrá crear cursos y ver solo los suyos; tú ves los de toda la corporación.",
  inviteFailed: "No pudimos enviar la invitación. Verifica el correo e inténtalo nuevamente.",
  accessGranted: "Esa persona ya tenía cuenta en Clarity, así que se le habilitó el acceso directo a tu corporación.",
};

const ROLE_LABEL = { owner: "Jefe", instructor: "Profesor" };

// Adaptador: el diálogo compartido envía `adminEmail`; acá el campo es el correo del profesor.
const inviteFromDialog = ({ name, adminEmail }) => inviteInstructor({ name, email: adminEmail });

/**
 * Equipo del proveedor — solo para el jefe de la corporación. Lista a sus
 * miembros e invitaciones pendientes, y le permite invitar o quitar profesores.
 * Misma estructura y estilos que la tabla de proveedores del Developer.
 */
const EquipoProveedor = () => {
  const toast = useToast();
  const [team, setTeam] = useState(null);
  const [toRemove, setToRemove] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const load = useCallback(() => {
    listTeam()
      .then(setTeam)
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar el equipo.");
        setTeam({ members: [], invitations: [] });
      });
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmRemove = async () => {
    setIsRemoving(true);
    try {
      await removeMember(toRemove.source, toRemove.id);
      toast.success(`${toRemove.name} ya no tiene acceso a tu corporación.`);
      setToRemove(null);
      load();
    } catch (err) {
      toast.error(err.message || "No pudimos quitar a esa persona.");
    } finally {
      setIsRemoving(false);
    }
  };

  const cancelInvitation = async (invitation) => {
    const ok = await confirm({
      title: "Cancelar invitación",
      description: `El enlace que recibió ${invitation.email} dejará de funcionar. Puedes enviarle una invitación nueva cuando quieras.`,
      confirmLabel: "Revocar invitación",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await revokeInvitation(invitation.id);
      toast.success(`Invitación a ${invitation.email} cancelada.`);
      load();
    } catch (err) {
      toast.error(err.message || "No pudimos cancelar la invitación.");
    }
  };

  return (
    <div className="data-tab">
      <SectionHeader
        badge="Proveedor"
        title="Equipo"
        subtitle="Invita a los profesores de tu corporación para que suban cursos."
        actions={<CreateCompanyDialog create={inviteFromDialog} copy={INSTRUCTOR_COPY} onCreated={load} />}
      />

      {team === null ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
          <Spinner size="lg" />
        </div>
      ) : (
        <>
          <Card padding="none">
            {team.members.length === 0 ? (
              <EmptyState icon={<Users size={32} />} title="Sin miembros" description="Cuando invites profesores aparecerán aquí." />
            ) : (
              <DataTable>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Correo</th>
                      <th>Rol</th>
                      <th>Estado</th>
                      <th aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {team.members.map((member) => (
                      <tr key={`${member.source}-${member.id}`}>
                        <td className="col-name">
                          {member.name}
                          {member.isSelf && <span className="col-muted"> (tú)</span>}
                        </td>
                        <td className="col-muted">{member.email}</td>
                        <td>{ROLE_LABEL[member.role]}</td>
                        <td>
                          <Badge variant={ACCESS_STATUS_VARIANT[member.status]}>{ACCESS_STATUS_LABEL[member.status]}</Badge>
                        </td>
                        <td>
                          {member.role === "instructor" && (
                            <ActionMenu
                              ariaLabel={`Acciones de ${member.name}`}
                              items={[{ label: "Quitar del equipo", icon: <UserMinus size={15} />, danger: true, onClick: () => setToRemove(member) }]}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
            )}
          </Card>

          {team.invitations.length > 0 && (
            <Card padding="none">
              <DataTable>
                  <thead>
                    <tr>
                      <th>Invitaciones pendientes</th>
                      <th>Correo</th>
                      <th>Vence</th>
                      <th aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {team.invitations.map((invitation) => (
                      <tr key={invitation.id}>
                        <td className="col-name">
                          <Mail size={14} style={{ marginRight: 8, verticalAlign: "-2px" }} />
                          {invitation.name}
                        </td>
                        <td className="col-muted">{invitation.email}</td>
                        <td className="col-muted">{new Date(invitation.expiresAt).toLocaleDateString("es-CO")}</td>
                        <td>
                          <ActionMenu
                            ariaLabel={`Acciones de la invitación a ${invitation.email}`}
                            items={[{ label: "Cancelar invitación", icon: <Trash2 size={15} />, danger: true, onClick: () => cancelInvitation(invitation) }]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
            </Card>
          )}
        </>
      )}

      {toRemove && (
        <ConfirmActionModal
          isOpen
          onClose={() => setToRemove(null)}
          onConfirm={confirmRemove}
          isSubmitting={isRemoving}
          title="Quitar del equipo"
          description={`${toRemove.name} no podrá entrar a tu corporación ni crear cursos. Sus cursos siguen contigo. Puedes enviarle una invitación nueva cuando quieras.`}
          confirmLabel="Quitar"
          tone="danger"
        />
      )}
      {confirmDialog}
    </div>
  );
};

export default EquipoProveedor;
