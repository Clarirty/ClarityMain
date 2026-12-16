import { getFromEmail, getResendClient } from '../config/resend.js';
import { buildContentNeedEmail, CONTENT_NEED_TEXTS } from './email/contentNeedEmail.js';
import { loadEmailTexts } from './email/emailOverrides.js';
import { emailAttachments, logoSource } from './email/emailLayout.js';

/**
 * Avisa por correo a Developer cuando aparece la primera necesidad abierta de
 * una competencia que ningún curso cubre. Va a CLARITY_NOTIFICATIONS_EMAIL
 * (uno o varios correos separados por coma). Si no está configurada solo se
 * deja constancia en el log: la necesidad igual queda en la cola de Cursos.
 */
export async function notifyContentNeed(need, { db, resend, env = process.env, texts } = {}) {
  const recipients = (env.CLARITY_NOTIFICATIONS_EMAIL || '').split(',').map(address => address.trim()).filter(Boolean);
  if (!recipients.length) {
    console.warn('[contentNeeds] Falta CLARITY_NOTIFICATIONS_EMAIL en Clarity/.env: la necesidad quedó en la cola de Cursos, pero no se avisó por correo.');
    return;
  }

  const client = db ?? (await import('../config/supabase.js')).supabase;
  const [skill, company] = await Promise.all([
    client.from('skills').select('name').eq('id', need.skill_id).maybeSingle(),
    client.from('companies').select('name').eq('id', need.company_id).maybeSingle(),
  ]);

  const logoSrc = logoSource({ env });
  const appUrl = (env.APP_URL || '').trim().replace(/\/$/, '');
  const { subject, html } = buildContentNeedEmail({
    skillName: skill.data?.name || 'Competencia',
    companyName: company.data?.name || 'Organización',
    source: need.source,
    reason: need.reason,
    queueUrl: appUrl ? `${appUrl}/developer/cursos` : null,
    logoSrc,
    texts: texts ?? (await loadEmailTexts('content_need', CONTENT_NEED_TEXTS)),
  });

  const { error } = await (resend ?? getResendClient(env)).emails.send({
    from: getFromEmail(env),
    to: recipients,
    subject,
    html,
    attachments: emailAttachments(logoSrc),
  });
  if (error) throw new Error(error.message);
}
