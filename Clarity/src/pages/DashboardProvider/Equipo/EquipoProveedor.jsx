import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Shield, User, UserPlus, Users } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { ConfirmActionModal, LoadError, RowsSkeleton, useConfirm, useToast } from "@/components/feedback";
import { Avatar, Badge, Button, DataTable, EmptyState } from "@/components/ui";
import { useAuth } from "@/auth/useAuth";
import CreateCompanyDialog from "@/features/people/CreateCompanyDialog";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT } from "@/features/people/status";
import { isProviderOwner } from "../providerRole";
import { inviteInstructor, listTeam, removeMember, revokeInvitation } from "./services/providerTeamService";
import "./EquipoProveedor.css";

const instructorCopy = (providerName) => ({
  action: "Invitar profesor",
  submit: "Enviar invitación",
  icon: <UserPlus size={16} />,
  nameLabel: "Nombre del profesor",
  namePlaceholder: "María Pérez",
  emailLabel: "Correo del profesor",
  emailPlaceholder: "profesor@corporacion.com",
  description: `Podrá crear cursos y enviarlos a revisión en nombre de ${providerName || "tu corporación"}. Verá solo los suyos; tú ves los de toda la corporación.`,
  inviteFailed: "No pudimos enviar la invitación. Verifica el correo e inténtalo nuevamente.",
  accessGranted: "Esa persona ya tenía cuenta en Clarity, así que se le habilitó el acceso directo a tu corporación.",
});

// Adaptador: el diálogo compartido envía `adminEmail`; acá el campo es el correo del profesor.
const inviteFromDialog = ({ name, adminEmail }) => inviteInstructor({ name, email: adminEmail });

const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** «Vence hoy», «Vence mañana» o «Vence el 5 ene». */
const expiryLabel = (value) => {
  const date = new Date(value);
  const days = Math.round((dayStart(date) - dayStart(new Date())) / 86_400_000);
  if (days <= 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  return `Vence el ${date.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}`;
};

/**
 * Equipo del proveedor — solo para el jefe de la corporación. Lista a sus
 * miembros e invitaciones pendientes, y le permite invitar o quitar profesores.
 * A un profesor que llegue por la URL se le explica que no le corresponde.
 */
const EquipoProveedor = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOwner = isProviderOwner(user);
  const providerName = user?.providerName ?? user?.providerAccess?.providerName;
  const [team, setTeam] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [toRemove, setToRemove] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const load = useCallback(() => {
    listTeam()
      .then((data) => { setTeam(data); setLoadError(null); })
      .catch((err) => setLoadError(err.message || "No pudimos cargar el equipo."));
  }, []);

  useEffect(() => {
    if (isOwner) load();
  }, [isOwner, load]);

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
      level: 1,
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

  const copy = instructorCopy(providerName);
  const invite = <CreateCompanyDialog create={inviteFromDialog} copy={copy} onCreated={load} />;
  // Solo quien figura: todavía no hay a quién listar.
  const alone = Boolean(team) && team.members.every((member) => member.isSelf);

  const content = () => {
    if (!isOwner) {
      return (
        <div className="provider-team-card">
          <EmptyState
            icon={<Lock size={24} />}
            title="Solo el jefe del proveedor gestiona el equipo"
            description="Pídele al jefe de tu corporación los cambios que necesites."
            action={<Button variant="secondary" size="sm" onClick={() => navigate("/provider/dashboard")}>Volver al Dashboard</Button>}
          />
        </div>
      );
    }
    if (team === null) {
      return loadError
        ? <LoadError title="No pudimos cargar el equipo" description={loadError} onRetry={() => { setLoadError(null); load(); }} />
        : <RowsSkeleton label="Cargando el equipo" />;
    }
    return (
      <>
        {alone ? (
          <div className="provider-team-card">
            <EmptyState icon={<Users size={24} />} title="Sin miembros" description="Por ahora solo estás tú. Invita a los profesores que crearán cursos." action={<CreateCompanyDialog create={inviteFromDialog} copy={copy} onCreated={load} />} />
          </div>
        ) : (
          <div className="provider-team-card">
            <DataTable>
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Rol</th>
                  <th scope="col" className="col-actions">Acción</th>
                </tr>
              </thead>
              <tbody>
                {team.members.map((member) => (
                  <tr key={`${member.source}-${member.id}`}>
                    <th scope="row">
                      <span className="provider-team-person">
                        <Avatar name={member.name || member.email} size="sm" />
                        <span>
                          <span className="provider-team-person__name">{member.name}</span>
                          <span className="provider-team-person__email">{member.email}</span>
                        </span>
                      </span>
                    </th>
                    <td>
                      <span className="provider-team-badges">
                        <Badge variant={member.role === "owner" ? "primary" : "neutral"}>
                          {member.role === "owner" ? <Shield size={12} aria-hidden="true" /> : <User size={12} aria-hidden="true" />}
                          {member.role === "owner" ? "Jefe" : "Profesor"}
                        </Badge>
                        {member.status !== "active" && <Badge variant={ACCESS_STATUS_VARIANT[member.status]}>{ACCESS_STATUS_LABEL[member.status]}</Badge>}
                      </span>
                    </td>
                    <td className="col-actions">
                      {member.isSelf && <span className="provider-team-self">Tú</span>}
                      {!member.isSelf && member.role === "instructor" && (
                        <Button variant="ghost" size="sm" aria-label={`Quitar del equipo a ${member.name}`} onClick={() => setToRemove(member)}>Quitar del equipo</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        )}

        {team.invitations.length > 0 && (
          <section className="provider-invitations" aria-labelledby="provider-invitations-title">
            <h2 id="provider-invitations-title">Invitaciones pendientes</h2>
            <ul>
              {team.invitations.map((invitation) => (
                <li key={invitation.id}>
                  <span>
                    <span className="provider-invitations__email">{invitation.email}</span>
                    <span className="provider-invitations__meta">{[invitation.name, expiryLabel(invitation.expiresAt)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Button variant="ghost" size="sm" aria-label={`Cancelar la invitación a ${invitation.email}`} onClick={() => cancelInvitation(invitation)}>Cancelar</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  };

  return (
    <div className="provider-team-page">
      <SectionHeader
        title="Equipo"
        subtitle={isOwner ? `Profesores de ${providerName || "tu corporación"}` : undefined}
        actions={isOwner && team ? invite : undefined}
      />
      {content()}

      {toRemove && (
        <ConfirmActionModal
          isOpen
          onClose={() => setToRemove(null)}
          onConfirm={confirmRemove}
          isSubmitting={isRemoving}
          title={`Quitar a ${toRemove.name} del equipo`}
          level={1}
          consequences={[
            "No podrá entrar a tu corporación ni crear cursos.",
            "Sus cursos quedan a cargo del jefe.",
            "Los cursos publicados siguen activos.",
          ]}
          confirmLabel="Quitar del equipo"
          tone="danger"
        />
      )}
      {confirmDialog}
    </div>
  );
};

export default EquipoProveedor;
