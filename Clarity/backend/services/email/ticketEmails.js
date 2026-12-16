import { renderEmail } from './emailLayout.js';
import { actionButton, detailsTable, quoteBlock, spacer } from './emailBlocks.js';
import { fillText, paragraphsHtml, subjectText } from './emailTexts.js';

const PRIORITY_LABELS = { low: 'Baja', medium: 'Media', high: 'Alta', urgent: 'Urgente' };
const STATUS_LABELS = { pending: 'Pendiente', in_progress: 'En progreso', resolved: 'Completado', closed: 'Cerrado' };

export const ticketStatusLabel = status => STATUS_LABELS[status] || 'Actualizado';

/** Textos originales (editables desde Settings → Correos del sistema). */
export const TICKET_CREATED_TEXTS = {
  subject: 'Nuevo ticket: {{title}}',
  heading: 'Nuevo ticket de soporte',
  intro: '**{{authorName}}** abrió un ticket de soporte.',
};
export const TICKET_CUSTOMER_REPLY_TEXTS = {
  subject: 'Nueva respuesta en el ticket: {{title}}',
  heading: 'Nueva respuesta',
  intro: '**{{authorName}}** de {{companyName}} respondió en **{{title}}**:',
};
export const TICKET_TEAM_UPDATE_TEXTS = {
  subject: '{{statusTitle}}: {{title}}',
  heading: '{{statusTitle}}',
  intro: 'Hola {{recipientName}},\n\n{{statusMessage}}',
};

/** Título y frase que dependen del estado del ticket: se pueden usar como `{{statusTitle}}` y `{{statusMessage}}`. */
export const ticketStatusTexts = status => ({
  statusTitle: status === 'resolved' ? 'Tu ticket está completado' : 'Novedades en tu ticket',
  statusMessage: status === 'resolved'
    ? 'El equipo de Clarity marcó tu ticket como completado. Revisa la respuesta y, si todo quedó bien, ciérralo; si no, responde y lo reabrimos.'
    : status === 'closed'
      ? 'Tu ticket quedó cerrado.'
      : 'El equipo de Clarity actualizó tu ticket.',
});

/** Al equipo de Clarity: alguien abrió un ticket nuevo. */
export function buildTicketCreatedEmail({ title, description, authorName, companyName, priority, ticketUrl, logoSrc, texts = TICKET_CREATED_TEXTS }) {
  const values = { title, description, authorName, companyName, priority: PRIORITY_LABELS[priority] || 'Media', ticketUrl };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${detailsTable([['Título', title], ['Empresa', companyName], ['Prioridad', PRIORITY_LABELS[priority] || 'Media']])}
${description ? `${spacer()}${quoteBlock(description)}` : ''}
${actionButton(ticketUrl, 'Ver el ticket')}`;
  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `${authorName} (${companyName}) abrió un ticket.`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}

/** Al equipo de Clarity: la persona que abrió el ticket respondió. */
export function buildTicketCustomerReplyEmail({ title, message, authorName, companyName, ticketUrl, logoSrc, texts = TICKET_CUSTOMER_REPLY_TEXTS }) {
  const values = { title, message, authorName, companyName, ticketUrl };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${quoteBlock(message)}
${actionButton(ticketUrl, 'Responder en el ticket')}`;
  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `${authorName} respondió en tu ticket «${title}».`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}

/** A quien abrió el ticket: el equipo respondió o cambió el estado. */
export function buildTicketTeamUpdateEmail({ title, recipientName, message, status, ticketUrl, logoSrc, texts = TICKET_TEAM_UPDATE_TEXTS }) {
  const statusLabel = ticketStatusLabel(status);
  const values = { title, recipientName: recipientName || '', message, status, ticketUrl, ...ticketStatusTexts(status) };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${detailsTable([['Ticket', title], ['Estado', statusLabel]])}
${message ? `${spacer()}${quoteBlock(message)}` : ''}
${actionButton(ticketUrl, 'Ver mi ticket')}`;
  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `Tu ticket «${title}» ahora está ${statusLabel.toLowerCase()}.`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}
