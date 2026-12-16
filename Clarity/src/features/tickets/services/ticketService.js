import { apiRequest } from '@/lib/apiRequest';

/**
 * Servicio Frontend para los tickets de soporte. Lo usan el equipo de Clarity
 * (Tickets) y los administradores de empresa (Soporte): el servidor decide qué
 * tickets ve cada quien y quién firma cada comentario.
 */

/** Empresas de `public.companies`, para que el equipo abra un ticket a nombre de una. */
export const getLmsCompanies = async () => {
  try {
    return await apiRequest('/users/companies');
  } catch (error) {
    console.error('Error en getLmsCompanies:', error);
    return [];
  }
};

export const getTickets = (status = null) => apiRequest(status ? `/tickets?status=${encodeURIComponent(status)}` : '/tickets');
export const getTicketById = id => apiRequest(`/tickets/${id}`);
export const createTicket = ticketData => apiRequest('/tickets', { method: 'POST', body: ticketData });
export const addActivity = (ticketId, content) => apiRequest(`/tickets/${ticketId}/activity`, { method: 'POST', body: { content } });
export const updateStatus = (ticketId, status) => apiRequest(`/tickets/${ticketId}/status`, { method: 'PATCH', body: { status } });
export const deleteTicket = ticketId => apiRequest(`/tickets/${ticketId}`, { method: 'DELETE' });
