import { DEFAULT_FROM_EMAIL, getFromEmail, getResendClient } from '../../config/resend.js';
import { emailAttachments, logoSource } from './emailLayout.js';
import { buildInvitationEmail, INVITATION_TEXTS } from './invitationEmail.js';
import { buildCargoConflictEmail, CARGO_CONFLICT_TEXTS } from './cargoConflictEmail.js';
import { buildContentNeedEmail, CONTENT_NEED_TEXTS } from './contentNeedEmail.js';
import {
  buildTicketCreatedEmail, buildTicketCustomerReplyEmail, buildTicketTeamUpdateEmail,
  TICKET_CREATED_TEXTS, TICKET_CUSTOMER_REPLY_TEXTS, TICKET_TEAM_UPDATE_TEXTS,
} from './ticketEmails.js';
import { ACCESS_REQUEST_TEXTS, buildAccessRequestEmail } from './accessRequestEmail.js';
import { placeholdersIn, resolveTexts } from './emailTexts.js';

/**
 * Los correos que Clarity Learning envía de verdad. Es la fuente de lo que
 * muestra Settings → Plantillas de correo: si se agrega un correo nuevo a la
 * app, se agrega aquí para que quede a la vista y se pueda probar.
 */
export const EMAIL_CATALOG = [
  {
    id: 'invitation',
    name: 'Invitación a Clarity Learning',
    summary: 'Al invitar a una persona',
    trigger: 'Al invitar a una persona a una empresa (una por una o por carga masiva de Excel) y al invitar a alguien al equipo interno de Clarity. Su botón lleva a aceptar la invitación y activar la cuenta.',
    recipient: 'La persona invitada.',
    build: buildInvitationEmail,
    defaults: INVITATION_TEXTS,
    sample: { userName: 'Ana Pérez', companyName: 'ClarityLearning', acceptUrl: 'https://tu-dominio.com/aceptar-invitacion?token=EJEMPLO' },
    variables: [
      { key: 'userName', description: 'Nombre de la persona invitada' },
      { key: 'companyName', description: 'Empresa a la que se invita' },
      { key: 'acceptUrl', description: 'Enlace del botón "Aceptar invitación"' },
    ],
    extraWarnings: () => [],
  },
  {
    id: 'cargo_conflict',
    name: 'Aviso de cargo en conflicto',
    summary: 'Cuando el cargo no coincide',
    trigger: 'Cuando alguien confirma, en su primer ingreso, un cargo distinto al que su empresa registró al invitarla.',
    recipient: 'El admin de la empresa y la dirección de avisos de Clarity (CLARITY_NOTIFICATIONS_EMAIL).',
    build: buildCargoConflictEmail,
    defaults: CARGO_CONFLICT_TEXTS,
    sample: { employeeName: 'Luis Gómez', employeeEmail: 'luis@empresa.com', companyName: 'ClarityLearning', employeeCargo: 'Contador', registeredCargo: 'Analista de datos' },
    variables: [
      { key: 'employeeName', description: 'Nombre de la persona' },
      { key: 'employeeEmail', description: 'Correo de la persona' },
      { key: 'companyName', description: 'Empresa' },
      { key: 'employeeCargo', description: 'Cargo que eligió la persona' },
      { key: 'registeredCargo', description: 'Cargo que registró la empresa' },
    ],
    extraWarnings: env => (env.CLARITY_NOTIFICATIONS_EMAIL?.trim() ? [] : ['Falta CLARITY_NOTIFICATIONS_EMAIL en Clarity/.env: este aviso solo le llega al admin de la empresa.']),
  },
  {
    id: 'content_need',
    name: 'Nueva necesidad de contenido',
    summary: 'Cuando falta un curso',
    trigger: 'Cuando una persona necesita formación en una competencia (por su examen diagnóstico, su empresa o sus objetivos) y todavía no hay ningún curso publicado que la cubra. Se avisa una vez por competencia mientras siga sin curso; al publicar uno, se asigna solo.',
    recipient: 'El equipo de Clarity (CLARITY_NOTIFICATIONS_EMAIL).',
    build: buildContentNeedEmail,
    defaults: CONTENT_NEED_TEXTS,
    sample: { skillName: 'Excel Básico', companyName: 'ClarityLearning', source: 'diagnostic', reason: 'Resultado diagnóstico: 1/3 en la competencia evaluada.', queueUrl: 'https://tu-dominio.com/developer/cursos' },
    variables: [
      { key: 'skillName', description: 'Competencia que no tiene curso' },
      { key: 'companyName', description: 'Empresa de la persona' },
      { key: 'source', description: 'Origen: diagnóstico, empresa u objetivo de la persona' },
      { key: 'reason', description: 'Motivo registrado' },
      { key: 'queueUrl', description: 'Enlace a la cola de necesidades en Cursos' },
    ],
    extraWarnings: env => (env.CLARITY_NOTIFICATIONS_EMAIL?.trim() ? [] : ['Falta CLARITY_NOTIFICATIONS_EMAIL en Clarity/.env: nadie recibe este aviso por correo (las necesidades igual aparecen en Cursos).']),
  },
  {
    id: 'ticket_created',
    name: 'Nuevo ticket de soporte',
    summary: 'Cuando alguien abre un ticket',
    trigger: 'Cuando un administrador de empresa (o quien sea) abre un ticket de soporte, incluida la solicitud de más cupo de cursos.',
    recipient: 'El equipo de Clarity (CLARITY_NOTIFICATIONS_EMAIL).',
    build: buildTicketCreatedEmail,
    defaults: TICKET_CREATED_TEXTS,
    sample: { title: 'Ampliación del cupo de cursos', description: 'Necesitamos ampliar el cupo de cursos propios de nuestra empresa.', authorName: 'Ana Pérez', companyName: 'ClarityLearning', priority: 'medium', ticketUrl: 'https://tu-dominio.com/developer/tickets' },
    variables: [
      { key: 'title', description: 'Título del ticket' },
      { key: 'description', description: 'Descripción que escribió la persona' },
      { key: 'authorName', description: 'Quién abrió el ticket' },
      { key: 'companyName', description: 'Empresa' },
      { key: 'priority', description: 'Prioridad' },
      { key: 'ticketUrl', description: 'Enlace al módulo de Tickets' },
    ],
    extraWarnings: env => (env.CLARITY_NOTIFICATIONS_EMAIL?.trim() ? [] : ['Falta CLARITY_NOTIFICATIONS_EMAIL en Clarity/.env: nadie recibe este aviso por correo (los tickets igual aparecen en Tickets).']),
  },
  {
    id: 'ticket_customer_reply',
    name: 'Respuesta de la persona en un ticket',
    summary: 'Cuando la persona responde',
    trigger: 'Cuando la persona que abrió un ticket escribe un comentario nuevo (también si reabre un ticket completado).',
    recipient: 'El equipo de Clarity (CLARITY_NOTIFICATIONS_EMAIL).',
    build: buildTicketCustomerReplyEmail,
    defaults: TICKET_CUSTOMER_REPLY_TEXTS,
    sample: { title: 'Ampliación del cupo de cursos', message: 'Gracias, ya veo el cupo ampliado, pero sigue marcando 0 / 1.', authorName: 'Ana Pérez', companyName: 'ClarityLearning', ticketUrl: 'https://tu-dominio.com/developer/tickets' },
    variables: [
      { key: 'title', description: 'Título del ticket' },
      { key: 'message', description: 'Comentario escrito' },
      { key: 'authorName', description: 'Quién respondió' },
      { key: 'companyName', description: 'Empresa' },
      { key: 'ticketUrl', description: 'Enlace al módulo de Tickets' },
    ],
    extraWarnings: env => (env.CLARITY_NOTIFICATIONS_EMAIL?.trim() ? [] : ['Falta CLARITY_NOTIFICATIONS_EMAIL en Clarity/.env: nadie recibe este aviso por correo (los tickets igual aparecen en Tickets).']),
  },
  {
    id: 'ticket_team_update',
    name: 'Novedades en tu ticket',
    summary: 'Cuando el equipo responde',
    trigger: 'Cuando el equipo de Clarity responde un ticket, lo pasa a En progreso, lo marca como completado o lo cierra.',
    recipient: 'La persona que abrió el ticket.',
    build: buildTicketTeamUpdateEmail,
    defaults: TICKET_TEAM_UPDATE_TEXTS,
    sample: { title: 'Ampliación del cupo de cursos', recipientName: 'Ana Pérez', message: 'Ampliamos el cupo a 5 cursos propios.', status: 'resolved', ticketUrl: 'https://tu-dominio.com/admin/soporte' },
    variables: [
      { key: 'title', description: 'Título del ticket' },
      { key: 'recipientName', description: 'Nombre de quien abrió el ticket' },
      { key: 'message', description: 'Respuesta del equipo, si la hay' },
      { key: 'status', description: 'Estado nuevo: pending, in_progress, resolved o closed' },
      { key: 'statusTitle', description: 'Título según el estado ("Tu ticket está completado" o "Novedades en tu ticket")' },
      { key: 'statusMessage', description: 'Frase según el estado (completado, cerrado o actualizado)' },
      { key: 'ticketUrl', description: 'Enlace a Soporte, donde se ve y se cierra' },
    ],
    extraWarnings: () => [],
  },
  {
    id: 'access_request',
    name: 'Nueva solicitud de acceso',
    summary: 'Cuando una empresa pide acceso',
    trigger: 'Cuando alguien completa el formulario «Solicitar acceso» de la página web. Sale marcado como importante y al responderlo se le escribe directo a esa persona. El mismo correo dentro de 24 horas no genera otro aviso.',
    recipient: 'El equipo de Clarity (ACCESS_REQUESTS_EMAIL o, si está vacío, CLARITY_NOTIFICATIONS_EMAIL).',
    build: buildAccessRequestEmail,
    defaults: ACCESS_REQUEST_TEXTS,
    sample: {
      name: 'Laura Martínez', role: 'Directora de talento humano', email: 'laura@empresa.com', phone: '+57 300 000 0000', company: 'Empresa de ejemplo',
      size: '201 a 1.000', country: 'Colombia', interests: ['Diagnóstico de competencias', 'Seguimiento y reportes'],
      message: 'Queremos medir las competencias del equipo comercial.', consentAt: '15 de diciembre de 2026, 10:30 a. m.',
    },
    variables: [
      { key: 'name', description: 'Nombre de quien pidió acceso' },
      { key: 'role', description: 'Su cargo' },
      { key: 'email', description: 'Su correo' },
      { key: 'phone', description: 'Su teléfono (o «No indicó»)' },
      { key: 'company', description: 'Empresa' },
      { key: 'size', description: 'Número de colaboradores' },
      { key: 'country', description: 'País' },
      { key: 'interests', description: 'Lo que le interesa resolver' },
      { key: 'consentAt', description: 'Fecha y hora en que autorizó el tratamiento de sus datos' },
    ],
    extraWarnings: env => (env.ACCESS_REQUESTS_EMAIL?.trim() || env.CLARITY_NOTIFICATIONS_EMAIL?.trim() ? [] : ['Falta ACCESS_REQUESTS_EMAIL (o CLARITY_NOTIFICATIONS_EMAIL) en Clarity/.env: nadie recibe este aviso (las solicitudes igual se guardan).']),
  },
];

function configurationWarnings(env) {
  const warnings = [];
  if (!env.RESEND_API_KEY?.trim()) warnings.push('Falta RESEND_API_KEY en Clarity/.env: no se puede enviar ningún correo.');
  if (!env.RESEND_FROM_EMAIL?.trim()) warnings.push(`Falta RESEND_FROM_EMAIL en Clarity/.env: se envía desde ${DEFAULT_FROM_EMAIL}, que solo entrega al correo dueño de la cuenta de Resend.`);
  return warnings;
}

/** Cada correo con lo necesario para mostrarlo: cuándo sale, a quién, remitente, asunto, textos editables y vista previa. */
export function describeEmails({ env = process.env, overrides = {} } = {}) {
  const preview = logoSource({ preview: true, env });
  return EMAIL_CATALOG.map(entry => {
    const texts = resolveTexts(entry.defaults, overrides[entry.id]);
    const { subject, html } = entry.build({ ...entry.sample, logoSrc: preview, texts });
    return {
      id: entry.id,
      name: entry.name,
      summary: entry.summary,
      trigger: entry.trigger,
      recipient: entry.recipient,
      from: getFromEmail(env),
      subject,
      defaults: entry.defaults,
      texts,
      customized: Boolean(overrides[entry.id]),
      variables: entry.variables,
      warnings: [...configurationWarnings(env), ...entry.extraWarnings(env)],
      html,
    };
  });
}

const failure = (status, message) => Object.assign(new Error(message), { status });
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** El correo del catálogo con ese id, o 404. */
export function requireCatalogEntry(id) {
  const entry = EMAIL_CATALOG.find(item => item.id === id);
  if (!entry) throw failure(404, 'Ese correo no existe en el catálogo.');
  return entry;
}

const LIMITS = { subject: 200, heading: 120, intro: 2000, outro: 2000 };
const FIELD_NAMES = { subject: 'El asunto', heading: 'El título', intro: 'El mensaje principal', outro: 'El mensaje final' };

/**
 * Valida los textos que se quieren guardar para un correo y devuelve solo los que difieren del
 * original (el resto queda en null: sigue usando el texto de la app). Texto plano: los `{{datos}}`
 * deben existir en ese correo y el asunto y el título van en una sola línea.
 */
export function validateEmailTexts(id, input = {}) {
  const entry = EMAIL_CATALOG.find(item => item.id === id);
  if (!entry) throw failure(404, 'Ese correo no existe en el catálogo.');
  const allowed = new Set(entry.variables.map(variable => variable.key));
  const fields = Object.keys(entry.defaults);
  const cleaned = {};
  for (const field of fields) {
    const text = String(input[field] ?? '').replace(/\r\n/g, '\n').trim();
    if (!text) throw failure(400, `${FIELD_NAMES[field]} no puede quedar vacío. Para volver al texto original usa «Restaurar original».`);
    if (text.length > LIMITS[field]) throw failure(400, `${FIELD_NAMES[field]} admite hasta ${LIMITS[field]} caracteres.`);
    if ((field === 'subject' || field === 'heading') && text.includes('\n')) throw failure(400, `${FIELD_NAMES[field]} debe ir en una sola línea.`);
    const unknown = placeholdersIn(text).find(key => !allowed.has(key));
    if (unknown) throw failure(400, `${FIELD_NAMES[field]} usa {{${unknown}}}, que no existe en este correo.`);
    cleaned[field] = text === entry.defaults[field] ? null : text;
  }
  return cleaned;
}

/**
 * Vista previa de un borrador (sin guardarlo): con lo que se está escribiendo, tolerante a campos a medio
 * escribir. Un campo vacío usa el texto original y uno largo se recorta; el escape lo hace cada correo.
 */
export function previewCatalogEmail(id, input = {}, { env = process.env } = {}) {
  const entry = requireCatalogEntry(id);
  const texts = Object.fromEntries(Object.keys(entry.defaults).map(field => [
    field,
    String(input[field] ?? '').replace(/\r\n/g, '\n').trim().slice(0, LIMITS[field]) || entry.defaults[field],
  ]));
  const { subject, html } = entry.build({ ...entry.sample, logoSrc: logoSource({ preview: true, env }), texts });
  return { subject, html };
}

/** Envía un correo del catálogo, con datos de ejemplo, a la dirección indicada. Con `texts` prueba un borrador sin guardar. */
export async function sendCatalogTestEmail({ id, to, texts }, { resend, env = process.env, overrides = {} } = {}) {
  const entry = EMAIL_CATALOG.find(item => item.id === id);
  if (!entry) throw failure(404, 'Ese correo no existe en el catálogo.');
  if (!EMAIL_FORMAT.test(String(to || '').trim())) throw failure(400, 'Escribe un correo válido para la prueba.');

  const draftTexts = texts ? resolveTexts(entry.defaults, validateEmailTexts(id, texts)) : resolveTexts(entry.defaults, overrides[entry.id]);
  const logoSrc = logoSource({ env });
  const { subject, html } = entry.build({ ...entry.sample, logoSrc, texts: draftTexts });
  const client = resend ?? getResendClient(env);
  const { data, error } = await client.emails.send({
    from: getFromEmail(env),
    to: [to.trim()],
    subject: `[PRUEBA] ${subject}`,
    html,
    attachments: emailAttachments(logoSrc),
  });
  if (error) throw failure(502, error.message || 'Resend no pudo enviar el correo de prueba.');
  return { id: data?.id ?? null };
}
