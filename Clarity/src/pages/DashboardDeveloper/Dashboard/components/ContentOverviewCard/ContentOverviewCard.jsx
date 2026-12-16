import React from "react";
import { ProgressBar, Badge } from "@/components/ui";
import { BookOpen, GraduationCap, Building2 } from "lucide-react";
import { plural } from "@/lib/plural";
import DashboardCard, { IconTile } from "../DashboardCard/DashboardCard";
import "./ContentOverviewCard.css";

/**
 * ContentOverviewCard — Resumen visual del estado de contenidos y entidades de la plataforma.
 * Muestra el avance de cursos, diagnósticos del laboratorio y organizaciones registradas.
 *
 * @param {Object} metrics - Métricas de cursos, exámenes y empresas
 */
const ContentOverviewCard = ({ metrics = {} }) => {
  const courses = metrics.courses || {};

  const totalCourses = courses.total ?? 0;
  const publishedCourses = courses.published ?? 0;
  const draftCourses = courses.draft ?? 0;
  const examsCount = courses.examsCount ?? 0;
  const totalCompanies = metrics.companies?.total ?? 0;

  const publishRate = totalCourses > 0 ? Math.round((publishedCourses / totalCourses) * 100) : 0;

  return (
    <DashboardCard
      title="Pulso de contenido y plataforma"
      subtitle="Salud del catálogo, el laboratorio y las organizaciones"
      action={<Badge variant="neutral">LMS</Badge>}
    >
      <div className="content-overview__body">
        {/* 1. Publicación de cursos */}
        <div className="content-overview__row">
          <IconTile tone="primary"><BookOpen size={18} /></IconTile>
          <div className="content-overview__main">
            <div className="content-overview__line">
              <span className="content-overview__title">Cursos en catálogo</span>
              <span className="content-overview__value">
                <strong>{publishedCourses}</strong> / {totalCourses} publicados
              </span>
            </div>
            <ProgressBar value={publishRate} size="sm" variant="success" className="content-overview__progress" />
            <div className="content-overview__line content-overview__line--footer">
              <span>{publishRate}% listos para alumnos</span>
              {draftCourses > 0 && <Badge variant="warning" dot={false}>{plural(draftCourses, "borrador", "borradores")}</Badge>}
            </div>
          </div>
        </div>

        {/* 2. Exámenes diagnósticos del laboratorio */}
        <div className="content-overview__row">
          <IconTile tone="violet"><GraduationCap size={18} /></IconTile>
          <div className="content-overview__main">
            <div className="content-overview__line">
              <span className="content-overview__title">Diagnósticos en laboratorio</span>
              <Badge variant="purple">{plural(examsCount, "examen", "exámenes")}</Badge>
            </div>
            <span className="content-overview__description">
              Evaluaciones de competencias por cargo asistidas por IA
            </span>
          </div>
        </div>

        {/* 3. Empresas registradas */}
        <div className="content-overview__row">
          <IconTile tone="success"><Building2 size={18} /></IconTile>
          <div className="content-overview__main">
            <div className="content-overview__line">
              <span className="content-overview__title">Empresas activas</span>
              <Badge variant="success">{plural(totalCompanies, "vinculada", "vinculadas")}</Badge>
            </div>
            <span className="content-overview__description">
              Organizaciones con alumnos y administradores activos
            </span>
          </div>
        </div>
      </div>
    </DashboardCard>
  );
};

export default ContentOverviewCard;
