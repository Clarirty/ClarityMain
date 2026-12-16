import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOGO_CID, escapeHtml, logoAttachment, logoSource } from '../services/email/emailLayout.js';
import { buildInvitationEmail } from '../services/email/invitationEmail.js';
import { buildCargoConflictEmail } from '../services/email/cargoConflictEmail.js';
import { buildContentNeedEmail } from '../services/email/contentNeedEmail.js';
import { EMAIL_CATALOG, describeEmails, sendCatalogTestEmail } from '../services/email/emailCatalog.js';
import { sendInvitationEmail } from '../services/invitationEmailService.js';
import { sendCargoConflictEmail } from '../services/cargoConflictEmailService.js';

const FROM = 'Clarity Learning <noreply@claritylearning.co>';
const fakeResend = (result = { data: { id: 'email_1' }, error: null }) => {
  const sent = [];
  return { sent, emails: { send: async payload => { sent.push(payload); return result; } } };
};

const invitation = { userName: 'Ana Pérez', companyName: 'ClarityLearning', acceptUrl: 'https://app.test/aceptar?token=abc', logoSrc: 'cid:clarity-logo' };

test('escapeHtml neutraliza los caracteres que rompen el HTML', () => {
  assert.equal(escapeHtml('<script>"a" & \'b\'</script>'), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  assert.equal(escapeHtml(null), '');
});

test('el logo es un PNG adjunto incrustado con su identificador', () => {
  const attachment = logoAttachment();
  assert.equal(attachment.contentId, LOGO_CID);
  assert.deepEqual([...attachment.content.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test('logoSource usa cid: al enviar, data URI en la vista previa y la URL pública si se configuró', () => {
  assert.equal(logoSource({ env: {} }), `cid:${LOGO_CID}`);
  assert.match(logoSource({ preview: true, env: {} }), /^data:image\/png;base64,/);
  assert.equal(logoSource({ env: { EMAIL_LOGO_URL: 'https://cdn.test/logo.png' } }), 'https://cdn.test/logo.png');
  assert.equal(logoSource({ preview: true, env: { INVITATION_EMAIL_LOGO_URL: 'https://cdn.test/viejo.png' } }), 'https://cdn.test/viejo.png');
});

test('la invitación lleva el logo, el nombre de la persona, la empresa y el enlace', () => {
  const { subject, html } = buildInvitationEmail(invitation);
  assert.equal(subject, 'Te invitaron a ClarityLearning en Clarity Learning');
  assert.match(html, /<img src="cid:clarity-logo"/);
  assert.match(html, /Hola Ana Pérez/);
  // Botón, enlace de respaldo y su texto visible.
  assert.equal(html.split('https://app.test/aceptar?token=abc').length - 1, 3);
  assert.equal(html.split('href="https://app.test/aceptar?token=abc"').length - 1, 2);
  assert.match(html, /Aceptar invitación/);
});

test('la invitación escapa lo que escribe la gente (nombre y empresa) para que no inyecte HTML', () => {
  const { html, subject } = buildInvitationEmail({ ...invitation, userName: '<img src=x onerror=alert(1)>', companyName: 'A & B <b>' });
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /A &amp; B &lt;b&gt;/);
  assert.equal(subject, 'Te invitaron a A & B <b> en Clarity Learning');
});

test('el aviso de cargo en conflicto muestra los dos cargos y usa la misma marca', () => {
  const { subject, html } = buildCargoConflictEmail({ employeeName: 'Luis', employeeEmail: 'luis@e.com', companyName: 'Acme', employeeCargo: 'Contador', registeredCargo: 'Analista', logoSrc: 'cid:clarity-logo' });
  assert.equal(subject, 'Cargo en conflicto — Luis en Acme');
  assert.match(html, /<img src="cid:clarity-logo"/);
  assert.match(html, /Contador/);
  assert.match(html, /Analista/);
  assert.match(html, /luis@e\.com/);
});

test('el catálogo tiene exactamente los correos que la app envía', () => {
  assert.deepEqual(EMAIL_CATALOG.map(email => email.id), ['invitation', 'cargo_conflict', 'content_need', 'ticket_created', 'ticket_customer_reply', 'ticket_team_update', 'access_request']);
});

test('describeEmails da, por correo, cuándo se envía, a quién, remitente, asunto y una vista previa con el logo incrustado', () => {
  const emails = describeEmails({ env: { RESEND_API_KEY: 're_x', RESEND_FROM_EMAIL: FROM, CLARITY_NOTIFICATIONS_EMAIL: 'avisos@clarity.co' } });
  assert.equal(emails.length, 7);
  for (const email of emails) {
    assert.ok(email.name && email.trigger && email.recipient && email.subject);
    // El resumen es lo que se ve en la lista: corto y sin nombres de variables técnicas.
    assert.ok(email.summary && email.summary.length <= 40, `resumen demasiado largo: ${email.summary}`);
    assert.doesNotMatch(email.summary, /[A-Z]{3,}_[A-Z_]+/);
    assert.equal(email.from, FROM);
    assert.match(email.html, /src="data:image\/png;base64,/);
    assert.ok(email.variables.length > 0);
    assert.deepEqual(email.warnings, []);
  }
});

test('describeEmails avisa lo que falta configurar para que funcionen', () => {
  const [invitationInfo, conflictInfo, needInfo] = describeEmails({ env: {} });
  assert.ok(invitationInfo.warnings.some(text => /RESEND_API_KEY/.test(text)));
  assert.ok(invitationInfo.warnings.some(text => /RESEND_FROM_EMAIL/.test(text)));
  assert.equal(invitationInfo.from, 'Clarity Learning <onboarding@resend.dev>');
  assert.ok(conflictInfo.warnings.some(text => /CLARITY_NOTIFICATIONS_EMAIL/.test(text)));
  assert.ok(needInfo.warnings.some(text => /CLARITY_NOTIFICATIONS_EMAIL/.test(text)));
  const accessInfo = describeEmails({ env: {} }).find(email => email.id === 'access_request');
  assert.ok(accessInfo.warnings.some(text => /ACCESS_REQUESTS_EMAIL/.test(text)));
});

test('el correo de prueba sale con el remitente configurado, asunto [PRUEBA] y el logo adjunto', async () => {
  const resend = fakeResend();
  const result = await sendCatalogTestEmail({ id: 'invitation', to: 'prueba@empresa.com' }, { resend, env: { RESEND_FROM_EMAIL: FROM } });
  assert.deepEqual(result, { id: 'email_1' });
  const [payload] = resend.sent;
  assert.equal(payload.from, FROM);
  assert.deepEqual(payload.to, ['prueba@empresa.com']);
  assert.match(payload.subject, /^\[PRUEBA\] Te invitaron a /);
  assert.match(payload.html, /cid:clarity-logo/);
  assert.equal(payload.attachments[0].contentId, LOGO_CID);
});

test('con una URL pública de logo no adjunta nada', async () => {
  const resend = fakeResend();
  await sendCatalogTestEmail({ id: 'cargo_conflict', to: 'a@b.co' }, { resend, env: { EMAIL_LOGO_URL: 'https://cdn.test/logo.png' } });
  assert.equal(resend.sent[0].attachments, undefined);
  assert.match(resend.sent[0].html, /https:\/\/cdn\.test\/logo\.png/);
});

test('el correo de prueba rechaza un correo inválido (400) y un correo del catálogo que no existe (404)', async () => {
  const bad = await sendCatalogTestEmail({ id: 'invitation', to: 'no-es-correo' }, { resend: fakeResend() }).catch(error => error);
  assert.equal(bad.status, 400);
  const missing = await sendCatalogTestEmail({ id: 'bienvenida_vieja', to: 'a@b.co' }, { resend: fakeResend() }).catch(error => error);
  assert.equal(missing.status, 404);
});

test('si Resend rechaza el envío de prueba el error llega con su mensaje', async () => {
  const resend = fakeResend({ data: null, error: { message: 'The domain is not verified' } });
  await assert.rejects(sendCatalogTestEmail({ id: 'invitation', to: 'a@b.co' }, { resend, env: {} }), /domain is not verified/);
});

test('la invitación real se envía con el logo adjunto y el asunto del catálogo', async () => {
  const resend = fakeResend();
  await sendInvitationEmail({ to: 'nuevo@empresa.com', userName: 'Nuevo', companyName: 'Acme', acceptUrl: 'https://app.test/a' }, { resend, env: { RESEND_FROM_EMAIL: FROM } });
  const [payload] = resend.sent;
  assert.equal(payload.from, FROM);
  assert.equal(payload.to, 'nuevo@empresa.com');
  assert.equal(payload.subject, 'Te invitaron a Acme en Clarity Learning');
  assert.equal(payload.attachments[0].contentId, LOGO_CID);
  assert.match(payload.html, /cid:clarity-logo/);
});

test('el aviso real de cargo en conflicto se envía al admin y a Clarity, con logo', async () => {
  const resend = fakeResend();
  await sendCargoConflictEmail(
    { employeeName: 'Luis', employeeEmail: 'l@e.com', companyName: 'Acme', employeeCargo: 'A', registeredCargo: 'B', adminEmail: 'admin@acme.com' },
    { resend, env: { RESEND_FROM_EMAIL: FROM, CLARITY_NOTIFICATIONS_EMAIL: 'avisos@clarity.co' } },
  );
  assert.deepEqual(resend.sent[0].to, ['admin@acme.com', 'avisos@clarity.co']);
  assert.equal(resend.sent[0].attachments[0].contentId, LOGO_CID);
});

test('el aviso de cargo en conflicto sin destinatarios no envía nada', async () => {
  const resend = fakeResend();
  await sendCargoConflictEmail({ employeeName: 'L', employeeEmail: 'l@e.com', companyName: 'Acme', employeeCargo: 'A', registeredCargo: 'B', adminEmail: null }, { resend, env: {} });
  assert.equal(resend.sent.length, 0);
});

test('el aviso de necesidad de contenido explica qué falta, para quién y qué pasa al publicar el curso', () => {
  const { subject, html } = buildContentNeedEmail({ skillName: 'Excel Básico', companyName: 'Acme', source: 'diagnostic', reason: 'Resultado diagnóstico: 1/3 en la competencia evaluada.', queueUrl: 'https://app.test/developer/cursos', logoSrc: 'cid:clarity-logo' });
  assert.equal(subject, 'Falta un curso: Excel Básico');
  assert.match(html, /<img src="cid:clarity-logo"/);
  assert.match(html, /Excel Básico/);
  assert.match(html, /Acme/);
  assert.match(html, /Examen diagnóstico/);
  assert.match(html, /Resultado diagnóstico: 1\/3/);
  assert.match(html, /href="https:\/\/app\.test\/developer\/cursos"/);
  assert.match(html, /se asignará automáticamente/);
  // El plazo lo define cada empresa; a Developer no se le muestra ninguna fecha límite.
  assert.doesNotMatch(html, /Vencimiento|Vence/);
});

test('el aviso de necesidad de contenido escapa lo que escribe la gente', () => {
  const { html } = buildContentNeedEmail({ skillName: '<b>Excel</b>', companyName: 'A & B', source: 'assistant', reason: '<script>x</script>', queueUrl: null, logoSrc: 'cid:clarity-logo' });
  assert.match(html, /Objetivo de aprendizaje/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;b&gt;Excel&lt;\/b&gt;/);
  assert.doesNotMatch(html, /Ver necesidades de contenido/);
});
