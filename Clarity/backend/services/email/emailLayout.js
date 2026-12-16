import { readFileSync } from 'node:fs';
import { escapeHtml } from '../../utils/escapeHtml.js';

/**
 * Diseño común de los correos de Clarity Learning: encabezado oscuro con el
 * logo, tarjeta blanca con el contenido y pie.
 *
 * El logo viaja como imagen adjunta incrustada (`cid:`), que Gmail, Outlook y
 * Apple Mail muestran sin pedir permiso para "cargar imágenes" ni depender de
 * una URL pública. Si se define EMAIL_LOGO_URL en Clarity/.env se usa esa URL
 * en su lugar (también vale la variable anterior INVITATION_EMAIL_LOGO_URL).
 */
export const LOGO_CID = 'clarity-logo';

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export { escapeHtml };

let logoBuffer;
const readLogo = () => (logoBuffer ??= readFileSync(new URL('../../assets/email/logo.png', import.meta.url)));

export const logoAttachment = () => ({ filename: 'clarity-learning.png', content: readLogo(), contentId: LOGO_CID });

/** De dónde carga el logo el correo: URL pública si existe; si no, `cid:` al enviar y data URI en la vista previa. */
export function logoSource({ preview = false, env = process.env } = {}) {
  const publicUrl = (env.EMAIL_LOGO_URL || env.INVITATION_EMAIL_LOGO_URL || '').trim();
  if (publicUrl) return publicUrl;
  return preview ? `data:image/png;base64,${readLogo().toString('base64')}` : `cid:${LOGO_CID}`;
}

/** Adjuntos que necesita el correo: solo el logo, y solo si va incrustado. */
export const emailAttachments = logoSrc => (logoSrc.startsWith('cid:') ? [logoAttachment()] : undefined);

export function renderEmail({ preheader, heading, bodyHtml, logoSrc }) {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="color-scheme" content="light"/><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background-color:#F4F7FF;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F4F7FF;"><tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
<tr><td style="background-color:#071120;padding:26px 40px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:14px;vertical-align:middle;"><img src="${escapeHtml(logoSrc)}" width="56" height="56" alt="Clarity Learning" style="display:block;width:56px;height:56px;border:0;border-radius:14px;"/></td>
<td style="vertical-align:middle;font-family:${FONT};"><div style="color:#ffffff;font-size:19px;line-height:24px;font-weight:700;letter-spacing:-0.01em;">Clarity Learning</div><div style="color:#7ee7ff;font-size:12px;line-height:18px;margin-top:2px;">Plataforma de capacitación y desarrollo</div></td>
</tr></table>
</td></tr>
<tr><td style="padding:44px 40px 36px 40px;font-family:${FONT};color:#071120;">
<table role="presentation" width="48" cellpadding="0" cellspacing="0" border="0"><tr><td style="height:4px;background-color:#00b8ff;border-radius:4px;font-size:0;line-height:0;">&nbsp;</td></tr></table>
<h1 style="margin:22px 0 16px 0;padding:0;color:#071120;font-size:28px;line-height:36px;font-weight:600;letter-spacing:-0.5px;">${escapeHtml(heading)}</h1>
${bodyHtml}
</td></tr>
<tr><td align="center" style="background-color:#071120;padding:26px 40px;font-family:${FONT};">
<div style="color:#ffffff;font-size:13px;line-height:20px;font-weight:600;">Clarity Learning</div>
<div style="color:#94A3B8;font-size:11px;line-height:18px;margin-top:6px;">© ${year} Clarity Learning. Todos los derechos reservados.</div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
