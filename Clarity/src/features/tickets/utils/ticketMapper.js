/**
 * Utilidades para mapear datos de tickets entre Backend y Frontend
 */

export const PRIORITY_MAP = {
  low: { label: "Baja", color: "var(--green-500)" },
  medium: { label: "Media", color: "var(--amber-500)" },
  high: { label: "Alta", color: "var(--red-500)" },
  urgent: { label: "Urgente", color: "var(--chart-5)" }
};

export const CATEGORY_MAP = {
  support: "Soporte",
  billing: "Facturación o cupos",
  technical: "Error técnico",
  other: "Otro"
};

export const STATUS_MAP = {
  pending: { label: "Pendiente", variant: "warning" },
  in_progress: { label: "En progreso", variant: "info" },
  resolved: { label: "Completado", variant: "success" },
  closed: { label: "Cerrado", variant: "neutral" }
};

/** Opciones del selector de estado (misma fuente que STATUS_MAP). */
export const STATUS_OPTIONS = Object.entries(STATUS_MAP).map(([value, { label }]) => ({ value, label }));

const DATE_FORMAT = new Intl.DateTimeFormat("es-CO");
const MOMENT_FORMAT = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Antigüedad corta para la bandeja: "25 min", "5 h", "3 d". */
export const formatAge = (value, now = Date.now()) => {
  if (!value) return "";
  const min = Math.max(0, Math.round((now - new Date(value).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} d`;
};
export const formatMoment = value => (value ? MOMENT_FORMAT.format(new Date(value)) : "");

/**
 * Transforma un ticket del backend al formato esperado por el frontend
 */
export const mapTicketData = (ticket) => {
  if (!ticket) return null;

  return {
    ...ticket,
    reference: ticket.ticket_number ? `#TCK-${String(ticket.ticket_number).padStart(4, '0')}` : '#TCK—',
    company: ticket.companies?.name || "Sin empresa",
    userName: ticket.users?.full_name || "Usuario desconocido",
    userEmail: ticket.users?.email,
    priorityKey: ticket.priority,
    priority: PRIORITY_MAP[ticket.priority]?.label || ticket.priority,
    priorityColor: PRIORITY_MAP[ticket.priority]?.color,
    statusKey: ticket.status,
    categoryLabel: CATEGORY_MAP[ticket.category] || ticket.category,
    status: STATUS_MAP[ticket.status]?.label || ticket.status,
    statusVariant: STATUS_MAP[ticket.status]?.variant,
    date: DATE_FORMAT.format(new Date(ticket.created_at)),
    createdLabel: formatMoment(ticket.created_at),
    ageLabel: formatAge(ticket.created_at),
    activity: (ticket.ticket_activity || []).map(act => ({
      id: act.id,
      content: act.content,
      userId: act.user_id,
      userName: act.users?.full_name || "Persona eliminada",
      isTeam: act.users?.role === "Developer",
      type: act.type,
      when: formatMoment(act.created_at),
    })),
    // Solo cuentan los comentarios, no los cambios de estado que registra el sistema.
    messageCount: (ticket.ticket_activity || []).filter(act => act.type === "message").length,
  };
};
