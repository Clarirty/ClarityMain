import React from "react";
import { plural } from "@/lib/plural";
import DashboardCard from "../DashboardCard/DashboardCard";
import "./ActivityLog.css";

const timeOf = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: false });
  return date.toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(".", "");
};

/**
 * ActivityLog — lo último que pasó en la plataforma, como en la captura: hora en monoespaciada y una línea de texto.
 * Con lo que ya trae /dashboard/metrics: los tickets recientes y el tamaño del catálogo y de la comunidad.
 */
const ActivityLog = ({ metrics = {} }) => {
  const recentTickets = metrics.tickets?.recent || [];
  const publishedCourses = metrics.courses?.published || 0;
  const activeUsers = metrics.users?.active || 0;
  const items = [
    ...recentTickets.slice(0, 4).map((ticket) => ({
      id: ticket.id,
      time: timeOf(ticket.created_at),
      text: <>{ticket.users?.full_name || ticket.companies?.name || "Alguien"} reportó «{ticket.title}»</>,
    })),
    { id: "courses", time: "Hoy", text: <>Catálogo: {plural(publishedCourses, "curso activo", "cursos activos")} en plataforma</> },
    { id: "users", time: "Hoy", text: <>Comunidad: {plural(activeUsers, "usuario activo", "usuarios activos")}</> },
  ];

  return (
    <DashboardCard title="Actividad reciente del sistema">
      <ol className="activity-log__list">
        {items.map((item) => (
          <li key={item.id}>
            <time>{item.time}</time>
            <span>{item.text}</span>
          </li>
        ))}
      </ol>
    </DashboardCard>
  );
};

export default ActivityLog;
