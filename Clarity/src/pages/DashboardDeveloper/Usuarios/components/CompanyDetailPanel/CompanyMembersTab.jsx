import React from "react";
import { ArrowLeftRight, Pencil, Upload, UserPlus, Users as UsersIcon } from "lucide-react";
import { Avatar, Badge, Button, DataTable, InlineEmpty } from "@/components/ui";
import { Alert, Spinner } from "@/components/feedback";
import { Select } from "@/components/form";
import { plural } from "@/lib/plural";
import MembershipActions from "../MembershipActions/MembershipActions";
import RoleSelect from "../RoleSelect/RoleSelect";
import PendingInvitationsSection from "../PendingInvitationsSection/PendingInvitationsSection";
import { deactivateMembership, deleteMembership, reactivateMembership, updateMembershipRole } from "../../services/adminService";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT } from "@/features/people/status";

/** Pestaña «Usuarios»: la planta con su cargo (editable), el rol, el estado y las invitaciones pendientes. */
const CompanyMembersTab = ({ organizationId, members, invitations, positions, cargo, onInvite, onUpload, refresh }) => {
  const conflicts = (members ?? []).filter((member) => member.cargoStatus === "mismatch");
  return (
    <>
      <div className="company-tab-bar">
        <p>Cambiar el cargo aquí cambia su diagnóstico.</p>
        <Button variant="secondary" size="sm" iconLeft={<Upload size={16} />} onClick={onUpload}>Cargar Excel</Button>
        <Button size="sm" iconLeft={<UserPlus size={16} />} onClick={onInvite}>Invitar usuario</Button>
      </div>

      {conflicts.length > 0 && (
        <Alert variant="warning" icon={<ArrowLeftRight size={16} />} title={plural(conflicts.length, "conflicto de cargo", "conflictos de cargo")}>
          <span>{conflicts.map((member) => member.name).join(", ")}: el cargo registrado no coincide con el que confirmó en la plataforma.</span>
          <Button variant="secondary" size="sm" onClick={() => cargo.start(conflicts[0])}>Resolver</Button>
        </Alert>
      )}

      {members === null ? (
        <div className="company-section-loading"><Spinner /></div>
      ) : members.length === 0 ? (
        <InlineEmpty icon={<UsersIcon size={14} />}>Todavía no hay usuarios en esta empresa.</InlineEmpty>
      ) : (
        <div className="company-table">
          <DataTable>
            <thead>
              <tr><th>Persona</th><th>Cargo</th><th>Rol</th><th>Estado</th><th className="col-actions">Acción</th></tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.membershipId}>
                  <td>
                    <div className="company-person">
                      <Avatar name={member.name} size="sm" />
                      <div className="company-member-info">
                        <p className="company-member-name">{member.name}</p>
                        <p className="company-member-email">{member.email}</p>
                        {member.cedula && <p className="company-member-email">{member.cedula}</p>}
                      </div>
                    </div>
                  </td>
                  <td>
                    {cargo.email === member.email ? (
                      <div className="company-member-cargo-edit">
                        <Select
                          placeholder={positions === null ? "Cargando cargos..." : "Seleccionar cargo"}
                          value={cargo.draft}
                          onChange={cargo.setDraft}
                          options={(positions ?? []).map((p) => ({ value: p.name, label: p.name }))}
                          fullWidth
                        />
                        <div className="company-member-cargo-edit-actions">
                          <Button variant="ghost" size="sm" onClick={cargo.cancel} disabled={cargo.isSaving}>Cancelar</Button>
                          <Button size="sm" onClick={cargo.save} loading={cargo.isSaving}>Guardar</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="company-cargo">
                        <span>{member.cargo ?? "—"}</span>
                        <button type="button" className="company-member-cargo-edit-btn" onClick={() => cargo.start(member)} aria-label={`Editar cargo de ${member.name}`}>
                          <Pencil size={14} />
                        </button>
                        {member.cargoStatus === "mismatch" && <Badge variant="warning">Conflicto de cargo</Badge>}
                      </div>
                    )}
                  </td>
                  <td>
                    <RoleSelect roleSlug={member.roleSlug} onChange={(roleSlug) => updateMembershipRole(organizationId, member.membershipId, roleSlug).then(refresh)} />
                  </td>
                  <td><Badge variant={ACCESS_STATUS_VARIANT[member.status]}>{ACCESS_STATUS_LABEL[member.status]}</Badge></td>
                  <td className="col-actions">
                    <MembershipActions
                      status={member.status}
                      membershipId={member.membershipId}
                      entityLabel="acceso"
                      onDeactivate={(id) => deactivateMembership(organizationId, id).then(refresh)}
                      onReactivate={(id) => reactivateMembership(organizationId, id).then(refresh)}
                      onDelete={(id) => deleteMembership(organizationId, id).then(refresh)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}

      <PendingInvitationsSection organizationId={organizationId} invitations={invitations} onChanged={refresh} />
    </>
  );
};

export default CompanyMembersTab;
