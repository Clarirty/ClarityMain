import { escapeHtml, renderEmail } from './emailLayout.js';
import { detailsTable, quoteBlock, spacer } from './emailBlocks.js';
import { fillText, paragraphsHtml, subjectText } from './emailTexts.js';

/** Textos originales (editables desde Settings → Plantillas de correo). */
export const ACCESS_REQUEST_TEXTS = {
  subject: 'Nueva solicitud de acceso: {{company}} · {{size}} colaboradores',
  heading: 'Nueva solicitud de acceso',
  intro: '**{{name}}**, {{role}} de **{{company}}**, pidió acceso a Clarity Learning desde la página web.',
  outro: 'Responda este correo para escribirle directamente a {{name}}.',
};

const NONE = 'No indicó';

/** Al equipo de Clarity: una empresa dejó sus datos en el formulario de la landing. */
export function buildAccessRequestEmail({ name, role, email, phone, company, size, country, interests = [], message, consentAt, logoSrc, texts = ACCESS_REQUEST_TEXTS }) {
  const values = { name, role, email, phone: phone || NONE, company, size, country, interests: interests.join(', ') || NONE, consentAt };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${detailsTable([['Nombre', name], ['Cargo', role], ['Correo', email], ['Teléfono', values.phone]])}
${spacer()}
${detailsTable([['Empresa', company], ['Colaboradores', size], ['País', country], ['Le interesa', values.interests]])}
${spacer()}
${message ? quoteBlock(message) : ''}
${paragraphsHtml(texts.outro, values, { lastBottom: 8 })}
<p style="margin:0;font-size:12px;line-height:18px;color:#64748B;">Autorizó el tratamiento de sus datos: ${escapeHtml(consentAt)}</p>`;

  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `${name} (${company}) pidió acceso a Clarity Learning.`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}
