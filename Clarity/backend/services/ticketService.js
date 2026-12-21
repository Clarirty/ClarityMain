import { supabase } from '../config/supabase.js';
import { notifyTicketEvent } from './ticketNotifier.js';
import { readTicketAttachment, removeTicketAttachment, uploadTicketAttachment } from './ticketAttachments.js';

/**
 * Tickets de soporte. Quién ve y hace qué:
 *
 *  - Equipo de Clarity (rol Developer): ve todos los tickets, responde, cambia
 *    el estado, los elimina y puede crear uno a nombre de una empresa.
 *  - Administrador de empresa: ve y responde los tickets de su empresa (el
 *    cupo y el soporte se comparten entre administradores) y puede cerrarlos.
 *  - Cualquier otra persona: solo los que abrió ella.
 *
 * El autor de un ticket o de un comentario es siempre quien tiene la sesión:
 * nunca se acepta `user_id` desde el navegador.
 */

export const TICKET_STATUSES = ['pending', 'in_progress', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES = ['support', 'billing', 'technical', 'other'];
// Valores que el formulario antiguo enviaba y que el enum de la base nunca aceptó.
const LEGACY_CATEGORIES = { bug: 'technical', feature: 'other' };
const STATUS_LABELS = { pending: 'Pendiente', in_progress: 'En progreso', resolved: 'Completado', closed: 'Cerrado' };

const TICKET_SELECT = '*, users(full_name, email), companies(name)';
// La lista no transporta capturas de hasta 5 MB por cada fila; se piden al abrir el detalle.
const TICKET_LIST_SELECT = 'id, user_id, company_id, title, description, priority, category, status, created_at, updated_at, ticket_number, users(full_name, email), companies(name), ticket_activity:support_ticket_events(id, type)';
const DETAIL_SELECT = `${TICKET_SELECT}, ticket_activity:support_ticket_events(id, type, content, created_at, user_id, users(full_name, role))`;

const ticketError = (status, code, message) => Object.assign(new Error(message), { status, code });
const isTeam = actor => actor.role === 'Developer';
const isCompanyAdmin = actor => actor.role === 'Admin' && Boolean(actor.company_id);

function requireActor(actor) {
  if (!actor?.id) throw ticketError(403, 'TICKETS_FORBIDDEN', 'Tu cuenta todavía no está lista para usar soporte.');
}

function canSee(actor, ticket) {
  return isTeam(actor) || ticket.user_id === actor.id || (isCompanyAdmin(actor) && ticket.company_id === actor.company_id);
}

const text = (value, { field, max, required = false }) => {
  const clean = String(value ?? '').trim();
  if (required && !clean) throw ticketError(400, 'INVALID_TICKET', `Escribe ${field}.`);
  if (clean.length > max) throw ticketError(400, 'INVALID_TICKET', `${field[0].toUpperCase()}${field.slice(1)} admite hasta ${max} caracteres.`);
  return clean;
};

export function createTicketService(db = supabase, { notify = notifyTicketEvent } = {}) {
  // El correo sale en segundo plano: crear o responder un ticket no espera a Resend, y si el envío falla
  // solo queda en el registro (el ticket ya está guardado).
  const safeNotify = event => {
    const fail = cause => console.error(`[tickets] no se pudo enviar el correo "${event.kind}":`, cause);
    try { Promise.resolve(notify(event)).catch(fail); }
    catch (cause) { fail(cause); }
  };

  async function load(actor, id, select = DETAIL_SELECT) {
    requireActor(actor);
    const { data, error } = await db.from('support_tickets').select(select).eq('id', id).maybeSingle();
    if (error) throw error;
    // 404 y no 403: no se confirma que exista un ticket ajeno.
    if (!data || !canSee(actor, data)) throw ticketError(404, 'TICKET_NOT_FOUND', 'No encontramos ese ticket.');
    return data;
  }

  async function list(actor, { status } = {}) {
    requireActor(actor);
    let query = db.from('support_tickets').select(TICKET_LIST_SELECT).order('created_at', { ascending: false });
    if (status) {
      if (!TICKET_STATUSES.includes(status)) throw ticketError(400, 'INVALID_STATUS', 'Ese estado no existe.');
      query = query.eq('status', status);
    }
    if (!isTeam(actor)) {
      query = isCompanyAdmin(actor) ? query.or(`user_id.eq.${actor.id},company_id.eq.${actor.company_id}`) : query.eq('user_id', actor.id);
    }
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  async function get(actor, id) {
    const ticket = await load(actor, id);
    ticket.ticket_activity = [...(ticket.ticket_activity || [])].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    if (ticket.attachment_path) ticket.attachment_url = await readTicketAttachment(db, ticket.attachment_path);
    // La ruta interna del almacenamiento no sirve de nada fuera del servidor: se entrega solo el enlace firmado.
    delete ticket.attachment_path;
    return ticket;
  }

  async function create(actor, input) {
    requireActor(actor);
    const category = LEGACY_CATEGORIES[input.category] || input.category || 'support';
    const priority = input.priority || 'medium';
    if (!CATEGORIES.includes(category)) throw ticketError(400, 'INVALID_TICKET', 'Elige una categoría válida.');
    if (!PRIORITIES.includes(priority)) throw ticketError(400, 'INVALID_TICKET', 'Elige una prioridad válida.');

    // Developer puede elegir la empresa: si no existe, 404 claro en vez de un error de llave foránea de la base.
    if (isTeam(actor) && input.company_id) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.company_id);
      const { data: company, error: companyError } = isUuid
        ? await db.from('companies').select('id').eq('id', input.company_id).maybeSingle()
        : { data: null, error: null };
      if (companyError) throw companyError;
      if (!company) throw ticketError(404, 'COMPANY_NOT_FOUND', 'Esa empresa no existe.');
    }

    const payload = {
      user_id: actor.id,
      // Developer puede abrir un ticket a nombre de una empresa; los demás, solo de la suya.
      company_id: isTeam(actor) ? (input.company_id || actor.company_id || null) : actor.company_id,
      title: text(input.title, { field: 'el título', max: 200, required: true }),
      description: text(input.description, { field: 'la descripción', max: 5000 }),
      priority, category, status: 'pending',
    };
    let path = null;
    if (input.attachment_url) {
      path = await uploadTicketAttachment(db, input.attachment_url);
      payload.attachment_path = path;
    }

    let data;
    try {
      const result = await db.from('support_tickets').insert([payload]).select(TICKET_SELECT).single();
      if (result.error) throw result.error;
      data = result.data;
    } catch (error) {
      if (path) {
        try { await removeTicketAttachment(db, path); }
        catch (cleanupError) { console.error('[tickets] no se pudo limpiar el archivo tras fallar la creación:', cleanupError); }
      }
      throw error;
    }
    safeNotify({ kind: 'created', ticket: data });
    return path ? { ...data, attachment_url: input.attachment_url } : data;
  }

  async function recordStatus(actor, ticket, status) {
    const { error } = await db.from('support_ticket_events').insert([{ ticket_id: ticket.id, user_id: actor.id, type: 'status_change', content: `Cambió el estado a ${STATUS_LABELS[status]}.` }]);
    if (error) throw error;
  }

  async function setStatus(actor, id, status) {
    const ticket = await load(actor, id, TICKET_SELECT);
    if (!TICKET_STATUSES.includes(status)) throw ticketError(400, 'INVALID_STATUS', 'Ese estado no existe.');
    if (ticket.status === status) return ticket;
    // Quien abrió el ticket (o administra su empresa) solo puede cerrarlo; reabrirlo es responder.
    if (!isTeam(actor) && status !== 'closed') throw ticketError(403, 'STATUS_FORBIDDEN', 'Para reabrir un ticket, escribe un comentario.');
    if (!isTeam(actor) && ticket.status === 'closed') throw ticketError(409, 'TICKET_CLOSED', 'Este ticket ya está cerrado.');

    const { data, error } = await db.from('support_tickets').update({ status, updated_at: new Date().toISOString() }).eq('id', id).select(TICKET_SELECT).single();
    if (error) throw error;
    await recordStatus(actor, data, status);
    if (isTeam(actor) && ticket.user_id !== actor.id) safeNotify({ kind: 'team_update', ticket: data });
    return data;
  }

  async function addActivity(actor, id, input) {
    const ticket = await load(actor, id, TICKET_SELECT);
    const content = text(input.content, { field: 'el comentario', max: 2000, required: true });
    if (ticket.status === 'closed' && !isTeam(actor)) throw ticketError(409, 'TICKET_CLOSED', 'Este ticket está cerrado. Abre uno nuevo si necesitas algo más.');

    const { data: activity, error } = await db.from('support_ticket_events').insert([{ ticket_id: id, user_id: actor.id, type: 'message', content }]).select('id, type, content, created_at, user_id').single();
    if (error) throw error;

    let current = ticket;
    if (isTeam(actor)) {
      // Responder saca el ticket de "Pendiente": ya alguien lo está atendiendo.
      if (ticket.status === 'pending') {
        ({ data: current } = await db.from('support_tickets').update({ status: 'in_progress', updated_at: new Date().toISOString() }).eq('id', id).select(TICKET_SELECT).single());
      }
      if (ticket.user_id !== actor.id) safeNotify({ kind: 'team_update', ticket: current, message: content });
    } else {
      // La persona respondió a algo ya completado: vuelve a la cola del equipo.
      if (ticket.status === 'resolved') {
        ({ data: current } = await db.from('support_tickets').update({ status: 'pending', updated_at: new Date().toISOString() }).eq('id', id).select(TICKET_SELECT).single());
      }
      safeNotify({ kind: 'customer_reply', ticket: current, message: content, authorName: actor.full_name });
    }
    return { ...activity, ticket_status: current.status };
  }

  async function remove(actor, id) {
    requireActor(actor);
    if (!isTeam(actor)) throw ticketError(403, 'TICKETS_FORBIDDEN', 'Solo el equipo de Clarity puede eliminar tickets.');
    const ticket = await load(actor, id, 'id, user_id, company_id, attachment_path');
    const { error } = await db.from('support_tickets').delete().eq('id', id); // la actividad se va por cascada
    if (error) throw error;
    if (ticket.attachment_path) {
      try { await removeTicketAttachment(db, ticket.attachment_path); }
      catch (cleanupError) { console.error('[tickets] no se pudo limpiar la imagen del ticket borrado:', cleanupError); }
    }
    return { success: true };
  }

  return { list, get, create, setStatus, addActivity, remove };
}
