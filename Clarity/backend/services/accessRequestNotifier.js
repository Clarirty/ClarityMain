import { getFromEmail, getResendClient } from '../config/resend.js';
import { ACCESS_REQUEST_TEXTS, buildAccessRequestEmail } from './email/accessRequestEmail.js';
import { emailAttachments, logoSource } from './email/emailLayout.js';
import { loadEmailTexts } from './email/emailOverrides.js';

/** Quién recibe las solicitudes: ACCESS_REQUESTS_EMAIL o, si está vacío, CLARITY_NOTIFICATIONS_EMAIL. */
export const accessRequestRecipients = (env = process.env) =>
  (env.ACCESS_REQUESTS_EMAIL?.trim() || env.CLARITY_NOTIFICATIONS_EMAIL || '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);

// Marca de "importante" que respetan Outlook y la mayoría de clientes (Gmail usa su propio criterio).
const HIGH_PRIORITY_HEADERS = { Importance: 'high', 'X-Priority': '1', 'X-MSMail-Priority': 'High' };

/**
 * Avisa al equipo de una solicitud de acceso nueva. "Responder" le escribe directo a quien la dejó.
 * Lanza si el envío falla: quien llama lo lanza en segundo plano y solo lo registra.
 */
export async function notifyAccessRequest(request, { resend, env = process.env, texts } = {}) {
  const to = accessRequestRecipients(env);
  if (!to.length) {
    console.warn('[access-requests] Falta ACCESS_REQUESTS_EMAIL (o CLARITY_NOTIFICATIONS_EMAIL): la solicitud quedó guardada pero no se avisó a nadie.');
    return;
  }

  const logoSrc = logoSource({ env });
  const email = buildAccessRequestEmail({
    ...request,
    logoSrc,
    texts: texts ?? (await loadEmailTexts('access_request', ACCESS_REQUEST_TEXTS)),
  });
  const { error } = await (resend ?? getResendClient(env)).emails.send({
    from: getFromEmail(env),
    to,
    replyTo: request.email,
    subject: email.subject,
    html: email.html,
    headers: HIGH_PRIORITY_HEADERS,
    attachments: emailAttachments(logoSrc),
  });
  if (error) throw new Error(error.message);
}
