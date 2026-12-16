import React from "react";
import { Badge, Button, Timeline, TimelineItem } from "@/components/ui";
import { Ticket, UserPlus, BookOpen } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { STATUS_MAP, formatMoment } from "@/features/tickets/utils/ticketMapper";
import { plural } from "@/lib/plural";
import DashboardCard from "../DashboardCard/DashboardCard";
import "./ActivityLog.css";

/**
 * ActivityLog — Línea de tiempo con la actividad reciente de la plataforma.
 * Muestra los últimos tickets y un resumen del catálogo y de la comunidad.
 *
 * @param {Object} metrics - Métricas para derivar actividades recientes
 */
const ActivityLog = ({ metrics = {} }) => {
  const navigate = useNavigate();
  const recentTickets = metrics.tickets?.recent || [];
  const publishedCourses = metrics.courses?.published || 0;
  const activeUsers = metrics.users?.active || 0;

  return (
    <DashboardCard
      title="Actividad reciente del sistema"
      subtitle="Últimas incidencias y estado de la plataforma"
      action={
        <Button variant="ghost" size="sm" onClick={() => navigate("/developer/tickets")}>
          Ver tickets
        </Button>
      }
    >
      <div className="activity-log__body">
        <Timeline>
          {recentTickets.length > 0 ? (
            recentTickets.slice(0, 3).map((ticket) => {
              const status = STATUS_MAP[ticket.status] || { label: ticket.status, variant: "neutral" };
              return (
                <TimelineItem
                  key={ticket.id}
                  icon={<Ticket size={16} color="var(--blue-700)" />}
                  content={
                    <span>
                      Ticket reportado: <strong>{ticket.title}</strong> por {ticket.users?.full_name || ticket.companies?.name || "Usuario"}
                    </span>
                  }
                  time={formatMoment(ticket.created_at)}
                  rightContent={<Badge variant={status.variant}>{status.label}</Badge>}
                />
              );
            })
          ) : (
            <TimelineItem
              icon={<Ticket size={16} color="var(--success-fg)" />}
              content="Sistema operativo sin incidencias pendientes"
              rightContent={<Badge variant="success">Estable</Badge>}
            />
          )}

          <TimelineItem
            icon={<BookOpen size={16} color="var(--success-fg)" />}
            content={
              <span>
                Catálogo de cursos: <strong>{plural(publishedCourses, "curso activo", "cursos activos")}</strong> en plataforma
              </span>
            }
            rightContent={<Badge variant="neutral">LMS</Badge>}
          />

          <TimelineItem
            icon={<UserPlus size={16} color="var(--accent)" />}
            content={
              <span>
                Comunidad: <strong>{plural(activeUsers, "usuario activo", "usuarios activos")}</strong>
              </span>
            }
            rightContent={<Badge variant="neutral">Cuentas</Badge>}
          />
        </Timeline>
      </div>
    </DashboardCard>
  );
};

export default ActivityLog;
