import { getAuthEnv } from '../config/env.js';
import { getFromEmail, getResendClient } from '../config/resend.js';
import { escapeHtml } from '../utils/escapeHtml.js';

/**
 * Avisos del flujo de revisión de cursos. Son correos funcionales (como el de
 * cargo en conflicto), no la invitación de marca.
 *
 * Nunca lanzan: un correo que no sale no puede impedir que se envíe, apruebe o
 * rechace un curso. Si falla (p. ej. Resend sin permiso para el dominio) solo se
 * registra en el log.
 */

const layout = ({ intro, details, buttonLabel, buttonUrl }) => `
  <div style="font-family: sans-serif; color: #071120; font-size: 15px; line-height: 24px; max-width: 560px;">
    <p>${intro}</p>
    ${details}
    <p style="margin: 24px 0;">
      <a href="${escapeHtml(buttonUrl)}" style="background: #1d4ed8; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600; display: inline-block;">${escapeHtml(buttonLabel)}</a>
    </p>
    <p style="color: #64748B; font-size: 12px;">Clarity Learning</p>
  </div>`;

async function send({ to, subject, html, label }) {
  try {
    const { error } = await getResendClient().emails.send({ from: getFromEmail(), to, subject, html });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error(`[course-review] No se pudo enviar el aviso (${label}):`, error.message);
  }
}

/** Aviso a Clarity: un proveedor envió un curso a revisión. */
export async function notifyCourseSubmitted({ courseTitle, providerName, submittedBy }) {
  const to = process.env.CLARITY_NOTIFICATIONS_EMAIL;
  if (!to) {
    console.warn('[course-review] Falta CLARITY_NOTIFICATIONS_EMAIL: no se avisó a Clarity del curso enviado a revisión.');
    return;
  }

  await send({
    to,
    label: 'envío a revisión',
    subject: `Curso por revisar — ${courseTitle}`,
    html: layout({
      intro: `<strong>${escapeHtml(providerName)}</strong> envió un curso a revisión.`,
      details: `<p style="margin: 0;">Curso: <strong>${escapeHtml(courseTitle)}</strong><br/>Enviado por: ${escapeHtml(submittedBy)}</p>`,
      buttonLabel: 'Revisar curso',
      buttonUrl: `${getAuthEnv().APP_URL}/developer/cursos`,
    }),
  });
}

/** Aviso al proveedor que envió el curso: Clarity lo aprobó o lo rechazó (con el motivo). */
export async function notifyCourseDecision({ to, courseTitle, decision, notes, reviewerName }) {
  if (!to) return;
  const approved = decision === 'approved';

  await send({
    to,
    label: approved ? 'curso aprobado' : 'curso rechazado',
    subject: approved ? `Tu curso fue aprobado — ${courseTitle}` : `Tu curso necesita cambios — ${courseTitle}`,
    html: layout({
      intro: approved
        ? `Clarity aprobó tu curso <strong>${escapeHtml(courseTitle)}</strong> y ya está publicado.`
        : `Clarity revisó tu curso <strong>${escapeHtml(courseTitle)}</strong> y necesita algunos cambios antes de aprobarlo.`,
      details: approved
        ? `<p style="margin: 0; color: #64748B;">Revisado por ${escapeHtml(reviewerName)}.</p>`
        : `<p style="margin: 0;"><strong>Motivo:</strong><br/>${escapeHtml(notes)}</p><p style="margin: 8px 0 0; color: #64748B;">Revisado por ${escapeHtml(reviewerName)}. Corrígelo y vuelve a enviarlo.</p>`,
      buttonLabel: 'Ir a mis cursos',
      buttonUrl: `${getAuthEnv().APP_URL}/provider/cursos`,
    }),
  });
}
