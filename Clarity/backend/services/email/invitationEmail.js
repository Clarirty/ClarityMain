import { escapeHtml, renderEmail } from './emailLayout.js';
import { fillText, paragraphsHtml, subjectText } from './emailTexts.js';

/** Textos originales (editables desde Settings → Correos del sistema). */
export const INVITATION_TEXTS = {
  subject: 'Te invitaron a {{companyName}} en Clarity Learning',
  heading: 'Has recibido una invitación',
  intro: 'Hola {{userName}},\n\nHas sido invitado a formar parte de {{companyName}} en Clarity Learning.',
};

/**
 * Correo de invitación a una empresa o al equipo interno: es el que activa la
 * cuenta (el botón lleva al enlace de aceptación). Ver invitationEmailService.js.
 */
export function buildInvitationEmail({ userName, companyName, acceptUrl, logoSrc, texts = INVITATION_TEXTS }) {
  const values = { userName, companyName, acceptUrl };
  const company = escapeHtml(companyName);
  const url = escapeHtml(acceptUrl);

  const bodyHtml = `${paragraphsHtml(texts.intro, values, { lastBottom: 24 })}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0b1729;border-radius:10px;"><tr><td style="padding:22px 24px;">
<div style="margin:0 0 6px 0;color:#7ee7ff;font-size:12px;line-height:18px;font-weight:500;">Empresa</div>
<div style="color:#ffffff;font-size:19px;line-height:28px;font-weight:600;">${company}</div>
</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:32px 0 28px 0;"><tr><td align="center" style="border-radius:8px;background-color:#1d4ed8;"><a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;border:1px solid #1d4ed8;border-radius:8px;background-color:#1d4ed8;color:#ffffff;font-size:14px;line-height:20px;font-weight:600;text-decoration:none;">Aceptar invitación</a></td></tr></table>
<p style="margin:0 0 16px 0;color:#64748B;font-size:13px;line-height:21px;">Esta invitación estará disponible durante el periodo establecido. Si no esperabas recibir este correo, puedes ignorarlo.</p>
<div style="height:1px;background-color:#E2E8F0;font-size:0;line-height:0;">&nbsp;</div>
<p style="margin:20px 0 0 0;color:#64748B;font-size:12px;line-height:19px;">Si el botón no funciona, copia y pega el siguiente enlace en tu navegador:</p>
<p style="margin:8px 0 0 0;font-size:12px;line-height:19px;word-break:break-all;"><a href="${url}" style="color:#1d4ed8;">${url}</a></p>`;

  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: 'Has recibido una invitación para unirte a Clarity Learning.', heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}
