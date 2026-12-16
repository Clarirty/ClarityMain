import React from "react";
import { StatCard } from "@/components/ui";
import { Ticket, Clock, BookOpen, Users } from "lucide-react";
import { plural } from "@/lib/plural";
import "./StatsGrid.css";

/**
 * StatsGrid — Grilla de métricas clave operativas para el desarrollador.
 * Prioriza tickets pendientes, en progreso, cursos activos y usuarios en plataforma.
 *
 * @param {Object} metrics - Objeto de métricas del sistema
 */
const StatsGrid = ({ metrics = {} }) => {
  const tickets = metrics.tickets || {};
  const courses = metrics.courses || {};
  const users = metrics.users || {};

  const pendingCount = tickets.pending ?? 0;
  const inProgressCount = tickets.inProgress ?? 0;
  const urgentCount = tickets.urgentCount ?? 0;

  const publishedCourses = courses.published ?? 0;
  const draftCourses = courses.draft ?? 0;

  const activeUsers = users.active ?? 0;
  const totalCompanies = metrics.companies?.total ?? 0;

  return (
    <div className="dashboard-stats-grid">
      {/* 1. Tickets pendientes (alerta si hay urgentes) */}
      <StatCard
        label="Tickets pendientes"
        value={pendingCount}
        icon={<Ticket size={20} />}
        variant={urgentCount > 0 ? "danger" : (pendingCount > 0 ? "warning" : "success")}
        trend={urgentCount > 0 ? { type: "down", value: plural(urgentCount, "urgente", "urgentes") } : (pendingCount === 0 ? "Al día" : undefined)}
      />

      {/* 2. Tickets en progreso */}
      <StatCard
        label="En resolución"
        value={inProgressCount}
        icon={<Clock size={20} />}
        variant="primary"
        trend={tickets.resolved ? plural(tickets.resolved, "resuelto", "resueltos") : undefined}
      />

      {/* 3. Cursos publicados */}
      <StatCard
        label="Cursos publicados"
        value={publishedCourses}
        icon={<BookOpen size={20} />}
        variant="success"
        trend={draftCourses > 0 ? plural(draftCourses, "borrador", "borradores") : undefined}
      />

      {/* 4. Usuarios activos */}
      <StatCard
        label="Usuarios activos"
        value={activeUsers}
        icon={<Users size={20} />}
        variant="purple"
        trend={totalCompanies > 0 ? plural(totalCompanies, "empresa", "empresas") : undefined}
      />
    </div>
  );
};

export default StatsGrid;
