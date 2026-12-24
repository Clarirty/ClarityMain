import React from "react";
import { Badge } from "@/components/ui";
import { SectionBlock } from "@/components/layout";
import DashboardCard from "../DashboardCard/DashboardCard";
import "./ContentOverviewCard.css";

const Facts = ({ title, rows }) => (
  <DashboardCard title={title}>
    <dl className="content-overview__facts">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.badge ? <Badge variant={row.badge}>{row.value}</Badge> : row.value}</dd>
        </div>
      ))}
    </dl>
  </DashboardCard>
);

/**
 * ContentOverviewCard — «Pulso de contenido y plataforma», como en la captura: tres tarjetas de pares dato–valor
 * (catálogo, laboratorio y organizaciones) con lo que ya trae /dashboard/metrics. Es informativo: lo urgente va arriba.
 */
const ContentOverviewCard = ({ metrics = {} }) => {
  const courses = metrics.courses || {};
  const total = courses.total ?? 0;
  const published = courses.published ?? 0;
  const drafts = courses.draft ?? 0;
  return (
    <SectionBlock title="Pulso de contenido y plataforma" action={<span className="content-overview__note">Informativo</span>} className="content-overview">
      <div className="content-overview__grid">
        <Facts title="Catálogo" rows={[
          { label: "Cursos publicados", value: published },
          { label: "En borrador", value: drafts, badge: drafts > 0 ? "warning" : null },
          { label: "Total de cursos", value: total },
          { label: "Listos para alumnos", value: `${total > 0 ? Math.round((published / total) * 100) : 0} %` },
        ]} />
        <Facts title="Laboratorio" rows={[
          { label: "Exámenes diagnósticos", value: courses.examsCount ?? 0 },
        ]} />
        <Facts title="Organizaciones" rows={[
          { label: "Empresas activas", value: metrics.companies?.active ?? 0 },
          { label: "Usuarios activos", value: metrics.users?.active ?? 0 },
        ]} />
      </div>
    </SectionBlock>
  );
};

export default ContentOverviewCard;
