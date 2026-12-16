import { getFromEmail, getResendClient } from '../config/resend.js';
import { emailAttachments, logoSource } from './email/emailLayout.js';
import {
  buildTicketCreatedEmail, buildTicketCustomerReplyEmail, buildTicketTeamUpdateEmail,
  TICKET_CREATED_TEXTS, TICKET_CUSTOMER_REPLY_TEXTS, TICKET_TEAM_UPDATE_TEXTS,
} from './email/ticketEmails.js';
import { loadEmailTexts } from './email/emailOverrides.js';

const teamRecipients = env => (env.CLARITY_NOTIFICATIONS_EMAIL || '').split(',').map(address => address.trim()).filter(Boolean);
const baseUrl = env => (env.APP_URL || '').trim().replace(/\/$/, '');

/**
 * Correos del sistema de tickets. Nunca hacen fallar la operación: quien llama
 * los invoca después de guardar y registra el error si el envío falla.
 *
 *  - created        -> equipo de Clarity (CLARITY_NOTIFICATIONS_EMAIL)
 *  - customer_reply -> equipo de Clarity
 *  - team_update    -> quien abrió el ticket (respuesta del equipo o cambio de estado)
 *
 * `ticket` trae `title`, `description`, `priority`, `status`, `users` (autor) y `companies`.
 */
export async function notifyTicketEvent({ kind, ticket, message = '', authorName = '' }, { resend, env = process.env, texts } = {}) {
  const logoSrc = logoSource({ env });
  const url = baseUrl(env);
  const company = ticket.companies?.name || 'Sin empresa';
  const author = authorName || ticket.users?.full_name || 'Una persona';

  let to; let email;
  if (kind === 'team_update') {
    to = ticket.users?.email ? [ticket.users.email] : [];
    email = buildTicketTeamUpdateEmail({
      title: ticket.title, recipientName: ticket.users?.full_name, message, status: ticket.status, ticketUrl: url ? `${url}/admin/soporte` : null, logoSrc,
      texts: texts ?? (await loadEmailTexts('ticket_team_update', TICKET_TEAM_UPDATE_TEXTS)),
    });
  } else {
    to = teamRecipients(env);
    const ticketUrl = url ? `${url}/developer/tickets` : null;
    email = kind === 'created'
      ? buildTicketCreatedEmail({
        title: ticket.title, description: ticket.description, authorName: author, companyName: company, priority: ticket.priority, ticketUrl, logoSrc,
        texts: texts ?? (await loadEmailTexts('ticket_created', TICKET_CREATED_TEXTS)),
      })
      : buildTicketCustomerReplyEmail({
        title: ticket.title, message, authorName: author, companyName: company, ticketUrl, logoSrc,
        texts: texts ?? (await loadEmailTexts('ticket_customer_reply', TICKET_CUSTOMER_REPLY_TEXTS)),
      });
  }

  if (!to.length) {
    console.warn(`[tickets] Sin destinatario para el aviso "${kind}" (falta CLARITY_NOTIFICATIONS_EMAIL o el correo de la persona): no se envió.`);
    return;
  }

  const { error } = await (resend ?? getResendClient(env)).emails.send({ from: getFromEmail(env), to, subject: email.subject, html: email.html, attachments: emailAttachments(logoSrc) });
  if (error) throw new Error(error.message);
}
