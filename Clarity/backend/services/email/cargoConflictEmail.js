import { renderEmail } from './emailLayout.js';
import { detailsTable } from './emailBlocks.js';
import { fillText, paragraphsHtml, subjectText } from './emailTexts.js';

/** Textos originales (editables desde Settings → Correos del sistema). */
export const CARGO_CONFLICT_TEXTS = {
  subject: 'Cargo en conflicto — {{employeeName}} en {{companyName}}',
  heading: 'Cargo en conflicto',
  intro: '**{{employeeName}}** ({{employeeEmail}}) reportó que el cargo que eligió al confirmar su cuenta no coincide con el que {{companyName}} registró al invitarlo.',
  outro: 'Confirmen entre ustedes cuál es el correcto y avísenle directamente a la persona para que pueda continuar. El sistema no reintenta esto solo.',
};

/**
 * Aviso de "cargo en conflicto": la persona eligió en /onboarding un cargo
 * distinto al que registró la empresa al invitarla. Ver cargoConflictEmailService.js.
 */
export function buildCargoConflictEmail({ employeeName, employeeEmail, companyName, employeeCargo, registeredCargo, logoSrc, texts = CARGO_CONFLICT_TEXTS }) {
  const values = { employeeName, employeeEmail, companyName, employeeCargo, registeredCargo };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${detailsTable([['Cargo que eligió la persona', employeeCargo], ['Cargo registrado por la empresa', registeredCargo]])}
${paragraphsHtml(texts.outro, values, { top: 24, lastBottom: 0 })}`;

  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `${employeeName} reportó un cargo distinto al que registró ${companyName}.`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}
