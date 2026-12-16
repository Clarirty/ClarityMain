import { getFromEmail, getResendClient } from '../config/resend.js';
import { buildInvitationEmail, INVITATION_TEXTS } from './email/invitationEmail.js';
import { loadEmailTexts } from './email/emailOverrides.js';
import { emailAttachments, logoSource } from './email/emailLayout.js';

/**
 * Correo de invitación a una empresa (o al equipo admin interno — ver
 * routes/adminTeamRoutes.js), portado de ClarityAuth/lib/invitation-email.ts.
 * No usa el correo automático de WorkOS Invitations a propósito: WorkOS no
 * permite desactivarlo, así que las invitaciones son propias (tabla
 * clarity_auth.invitations) y el correo sale por Resend. El diseño está en
 * email/invitationEmail.js.
 */
export async function sendInvitationEmail({ to, userName, companyName, acceptUrl }, { resend, env = process.env, texts } = {}) {
  const logoSrc = logoSource({ env });
  const { subject, html } = buildInvitationEmail({ userName, companyName, acceptUrl, logoSrc, texts: texts ?? (await loadEmailTexts('invitation', INVITATION_TEXTS)) });
  const client = resend ?? getResendClient(env);

  const { error } = await client.emails.send({
    from: getFromEmail(env),
    to,
    subject,
    html,
    attachments: emailAttachments(logoSrc),
  });

  if (error) {
    throw new Error(error.message);
  }
}
