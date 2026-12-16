import { renderEmail } from './emailLayout.js';
import { actionButton, detailsTable } from './emailBlocks.js';
import { fillText, paragraphsHtml, subjectText } from './emailTexts.js';

const SOURCE_LABELS = {
  diagnostic: 'Examen diagnóstico',
  company: 'Solicitud de la empresa',
  assistant: 'Objetivo de aprendizaje de una persona',
};

/** Textos originales (editables desde Settings → Correos del sistema). */
export const CONTENT_NEED_TEXTS = {
  subject: 'Falta un curso: {{skillName}}',
  heading: 'Falta un curso',
  intro: 'Una persona necesita formación en **{{skillName}}** y todavía no hay ningún curso publicado que la cubra.',
  outro: 'Cuando publiques un curso que cubra esta competencia, se asignará automáticamente a quienes lo necesitan. No tienes que hacer nada más.',
};

/**
 * Aviso a Developer: alguien necesita formación en una competencia y todavía
 * no hay ningún curso publicado que la cubra. Ver contentNeedNotifier.js.
 */
export function buildContentNeedEmail({ skillName, companyName, source, reason, queueUrl, logoSrc, texts = CONTENT_NEED_TEXTS }) {
  const values = { skillName, companyName, source: SOURCE_LABELS[source] || 'Asignación', reason: reason || 'Sin detalle', queueUrl };
  const bodyHtml = `${paragraphsHtml(texts.intro, values)}
${detailsTable([['Competencia', skillName], ['Empresa', companyName], ['Origen', values.source], ['Motivo', values.reason]])}
${paragraphsHtml(texts.outro, values, { top: 24, lastBottom: 0 })}
${actionButton(queueUrl, 'Ver necesidades de contenido', { top: 28 })}`;

  return {
    subject: subjectText(texts.subject, values),
    html: renderEmail({ preheader: `Se necesita un curso de ${skillName} para ${companyName}.`, heading: fillText(texts.heading, values), bodyHtml, logoSrc }),
  };
}
