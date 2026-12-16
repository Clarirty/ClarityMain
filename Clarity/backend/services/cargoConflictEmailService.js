import { getFromEmail, getResendClient } from '../config/resend.js';
import { buildCargoConflictEmail, CARGO_CONFLICT_TEXTS } from './email/cargoConflictEmail.js';
import { loadEmailTexts } from './email/emailOverrides.js';
import { emailAttachments, logoSource } from './email/emailLayout.js';

/**
 * Aviso de "cargo en conflicto" (ver POST /api/auth/cargo-conflict/notify):
 * la persona eligió un cargo en /onboarding distinto al que registró la
 * empresa al invitarla. La resolución en sí (quién tenía razón, corregir el
 * dato) queda por fuera del sistema por ahora — Clarity y la empresa se
 * ponen de acuerdo directamente y avisan a la persona; este correo es solo
 * la alerta inicial para que se enteren. El diseño está en
 * email/cargoConflictEmail.js.
 *
 * Va al admin de la empresa y a `CLARITY_NOTIFICATIONS_EMAIL`, a definir.
 */
export async function sendCargoConflictEmail({ employeeName, employeeEmail, companyName, employeeCargo, registeredCargo, adminEmail }, { resend, env = process.env, texts } = {}) {
  const recipients = [adminEmail, env.CLARITY_NOTIFICATIONS_EMAIL].filter(Boolean);

  if (recipients.length === 0) {
    console.warn('[cargo-conflict] Sin destinatarios configurados (falta admin_email de la empresa o CLARITY_NOTIFICATIONS_EMAIL) — no se mandó el aviso.');
    return;
  }

  const logoSrc = logoSource({ env });
  const { subject, html } = buildCargoConflictEmail({
    employeeName, employeeEmail, companyName, employeeCargo, registeredCargo, logoSrc,
    texts: texts ?? (await loadEmailTexts('cargo_conflict', CARGO_CONFLICT_TEXTS)),
  });
  const client = resend ?? getResendClient(env);

  const { error } = await client.emails.send({
    from: getFromEmail(env),
    to: recipients,
    subject,
    html,
    attachments: emailAttachments(logoSrc),
  });

  if (error) {
    throw new Error(error.message);
  }
}
