import PDFDocument from 'pdfkit';

const date = value => value
  ? new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  : 'Sin responder';
const answer = (question, index) => Number.isInteger(index)
  ? `${String.fromCharCode(65 + index)}) ${question.options[index] ?? ''}`
  : 'Sin respuesta';

/** Genera el informe de una sola versión con el resultado real de la persona. */
export function buildVersionReportPdf({ person, jobTitle, exam, result, questions }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Examen diagnóstico - versión ${exam.version}`, Author: 'Clarity Learning' } });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const heading = title => {
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(13).fillColor('#173a70').text(title);
      doc.moveDown(0.35).fillColor('#1b2637');
    };
    const line = (label, value) => {
      doc.font('Helvetica-Bold').fontSize(10).text(`${label}: `, { continued: true });
      doc.font('Helvetica').text(String(value ?? ''));
    };

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#173a70').text('Informe del examen diagnóstico');
    doc.font('Helvetica').fontSize(11).fillColor('#52647d').text(`Versión ${exam.version}`);
    doc.moveDown(0.8).fillColor('#1b2637');
    line('Persona', person.full_name);
    if (person.email) line('Correo', person.email);
    if (person.company) line('Empresa', person.company);
    line('Cargo', jobTitle);
    line('Creada', date(exam.createdAt));
    line('Respondida', date(exam.completedAt));

    heading('Resultado');
    if (!result) {
      doc.font('Helvetica').fontSize(10).text('Sin responder. Este informe muestra las preguntas y sus respuestas correctas.');
    } else {
      doc.font('Helvetica-Bold').fontSize(12).text(`${result.correct} de ${result.total} correctas (${result.percentage} %)`);
      heading('Resultado por competencia');
      for (const skill of result.bySkill) {
        const score = skill.total ? Math.round((skill.correct / skill.total) * 100) : 0;
        doc.font('Helvetica').fontSize(10).text(`${skill.skill_name}: ${skill.correct} de ${skill.total} (${score} %)`, { paragraphGap: 5 });
      }
    }

    const selected = result ? questions.filter(question => question.is_correct === false) : questions;
    heading(result ? 'Preguntas falladas' : 'Preguntas');
    if (!selected.length) doc.font('Helvetica').fontSize(10).text('No hubo preguntas falladas.');
    selected.forEach((question, index) => {
      doc.moveDown(0.5).font('Helvetica-Bold').fontSize(10).text(`${index + 1}. ${question.skill_name}`, { paragraphGap: 4 });
      doc.font('Helvetica').text(question.question, { paragraphGap: 5 });
      if (result) line('Su respuesta', answer(question, question.answer_index));
      // Sin clave (examen sin responder visto por la empresa) no se imprime.
      if (question.correct_index !== undefined) line('Respuesta correcta', answer(question, question.correct_index));
      if (question.rationale) line('Explicación', question.rationale);
    });
    doc.end();
  });
}
