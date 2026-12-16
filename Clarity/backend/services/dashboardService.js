import { supabase } from '../config/supabase.js';

const TICKET_COLUMNS = 'id, title, description, priority, status, category, created_at, users (full_name, email), companies (name)';

// Una consulta que solo cuenta (no baja filas). Si falla se registra y cuenta 0, para que el tablero
// siga mostrándose; así no se confunde "no hay datos" con "la consulta falló" al leer el log.
async function count(label, query) {
  try {
    const { count: total, error } = await query;
    if (error) throw error;
    return total ?? 0;
  } catch (cause) {
    console.error(`Error en getDashboardMetrics: falló el conteo de ${label}:`, cause);
    return 0;
  }
}

async function rows(label, query) {
  try {
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (cause) {
    console.error(`Error en getDashboardMetrics: falló la consulta de ${label}:`, cause);
    return [];
  }
}

const head = (table) => supabase.from(table).select('id', { count: 'exact', head: true });

/**
 * Métricas del tablero Developer. Todo son conteos hechos por la base de datos: antes se bajaban las tablas
 * enteras y se contaban en memoria, y el límite de 1000 filas de la API dejaba las cifras cortas.
 */
export const getDashboardMetrics = async () => {
  const [
    ticketsTotal, ticketsPending, ticketsInProgress, ticketsResolved, ticketsClosed, ticketsUrgent,
    coursesTotal, coursesPublished, coursesDraft, examsCount,
    usersTotal, usersActive, admins, developers, companiesTotal, companiesActive,
    activeTickets, latestTickets,
  ] = await Promise.all([
    count('tickets', head('support_tickets')),
    count('tickets pendientes', head('support_tickets').eq('status', 'pending')),
    count('tickets en curso', head('support_tickets').eq('status', 'in_progress')),
    count('tickets resueltos', head('support_tickets').eq('status', 'resolved')),
    count('tickets cerrados', head('support_tickets').eq('status', 'closed')),
    count('tickets urgentes', head('support_tickets').in('priority', ['urgent', 'high']).in('status', ['pending', 'in_progress'])),
    count('cursos', head('courses')),
    count('cursos publicados', head('courses').eq('status', 'published')),
    count('cursos en borrador', head('courses').eq('status', 'draft')),
    count('exámenes', head('diagnostic_exams')),
    count('usuarios', head('users')),
    count('usuarios activos', head('users').eq('status', 'active')),
    count('administradores', head('users').ilike('role', 'admin')),
    count('developers', head('users').ilike('role', 'developer')),
    count('empresas', head('companies')),
    count('empresas activas', head('companies').eq('status', 'active')),
    // Los 5 tickets del tablero: primero los pendientes o en curso; si faltan, se completan con los más recientes.
    rows('tickets activos', supabase.from('support_tickets').select(TICKET_COLUMNS).in('status', ['pending', 'in_progress']).order('created_at', { ascending: false }).limit(5)),
    rows('tickets recientes', supabase.from('support_tickets').select(TICKET_COLUMNS).order('created_at', { ascending: false }).limit(5)),
  ]);

  const activeIds = new Set(activeTickets.map(ticket => ticket.id));
  const recent = [...activeTickets, ...latestTickets.filter(ticket => !activeIds.has(ticket.id))].slice(0, 5);

  return {
    tickets: {
      total: ticketsTotal,
      pending: ticketsPending,
      inProgress: ticketsInProgress,
      resolved: ticketsResolved,
      closed: ticketsClosed,
      urgentCount: ticketsUrgent,
      recent,
    },
    courses: { total: coursesTotal, published: coursesPublished, draft: coursesDraft, examsCount },
    users: { total: usersTotal, active: usersActive, admins, developers },
    companies: { total: companiesTotal, active: companiesActive },
  };
};
