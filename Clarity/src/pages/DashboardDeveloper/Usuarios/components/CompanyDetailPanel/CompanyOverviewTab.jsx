import React from "react";
import { AlertTriangle } from "lucide-react";
import { Avatar, Badge, Button, InlineEmpty, PanelSection, ProgressBar } from "@/components/ui";
import { Alert } from "@/components/feedback";
import { Switch } from "@/components/form";
import CompanyContextCard from "../CompanyContextCard/CompanyContextCard";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT } from "@/features/people/status";

const Figure = ({ label, value, children }) => (
  <div className="company-figure">
    <span>{label}</span>
    <strong>{value}</strong>
    {children}
  </div>
);

/** Pestaña «Resumen» de la empresa: cupo de cursos, cifras, contexto, administradores y datos de la cuenta. */
const CompanyOverviewTab = ({ organizationId, company, members, positions, capacity, onExpandCapacity, onToggleAdminsTrain }) => {
  const admins = (members ?? []).filter((member) => member.roleSlug === "admin");
  const usage = capacity && capacity.limit > 0 ? Math.round((capacity.used / capacity.limit) * 100) : null;
  const isNearLimit = capacity && capacity.used >= capacity.limit * 0.9;
  const tone = !isNearLimit ? "primary" : capacity.used >= capacity.limit ? "danger" : "warning";

  return (
    <>
      {isNearLimit && (
        <Alert variant="warning" icon={<AlertTriangle size={16} />} title={`Usa ${capacity.used} de ${capacity.limit} cupos de cursos`}>
          <span>Al llegar al límite no podrá crear cursos nuevos.</span>
          <Button variant="secondary" size="sm" onClick={onExpandCapacity}>Ampliar</Button>
        </Alert>
      )}

      <div className="company-figures">
        <Figure label="Personas" value={members ? members.length : "—"} />
        <Figure label="Cargos" value={positions ? positions.length : "—"} />
        <Figure label="Capacidad de cursos" value={capacity ? `${capacity.used} / ${capacity.limit}` : "—"}>
          {usage != null && <ProgressBar value={usage} variant={tone} />}
          {capacity && <button type="button" className="company-link" onClick={onExpandCapacity}>Cambiar cupo</button>}
        </Figure>
      </div>

      <CompanyContextCard organizationId={organizationId} />

      <PanelSection title="Administradores">
        {admins.length === 0 ? (
          <InlineEmpty>Todavía no tiene administradores.</InlineEmpty>
        ) : (
          <div className="company-member-list">
            {admins.map((admin) => (
              <div className="company-member-row" key={admin.membershipId}>
                <Avatar name={admin.name} size="sm" />
                <div className="company-member-info">
                  <p className="company-member-name">{admin.name}</p>
                  <p className="company-member-email">{admin.email}</p>
                </div>
                <Badge variant={ACCESS_STATUS_VARIANT[admin.status]}>{ACCESS_STATUS_LABEL[admin.status]}</Badge>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <PanelSection title="Datos de la cuenta">
        <div className="company-info-list">
          <div className="company-info-row">
            <span className="company-info-label">Correo del administrador</span>
            <span className="company-info-value">{company.adminEmail ?? "—"}</span>
          </div>
          <div className="company-info-row">
            <span className="company-info-label">Administradores también se capacitan</span>
            <div className="company-info-value">
              <Switch checked={Boolean(company.adminsTrain)} onChange={onToggleAdminsTrain} aria-label="Administradores también se capacitan" />
            </div>
          </div>
          <div className="company-info-row">
            <span className="company-info-label">ID de organización</span>
            <span className="company-info-value company-info-value--mono">{organizationId}</span>
          </div>
        </div>
      </PanelSection>
    </>
  );
};

export default CompanyOverviewTab;
