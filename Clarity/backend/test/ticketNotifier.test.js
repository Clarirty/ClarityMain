import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyTicketEvent } from '../services/ticketNotifier.js';
import { describeEmails } from '../services/email/emailCatalog.js';

const ticket = { title: 'Cupo <b>', description: 'Necesito más', priority: 'high', status: 'resolved', users: { full_name: 'Ana', email: 'ana@acme.test' }, companies: { name: 'Acme' } };
const fakeResend = () => ({ sent: [], emails: { send: async function send(message) { fakeResend.last.push(message); return { error: null }; } } });
const env = { CLARITY_NOTIFICATIONS_EMAIL: 'equipo@clarity.test, otro@clarity.test', APP_URL: 'https://app.test/', RESEND_FROM_EMAIL: 'Clarity <no@clarity.test>' };
const send = async (kind, extra = {}, overrides = {}) => {
  fakeResend.last = [];
  await notifyTicketEvent({ kind, ticket, ...extra }, { resend: fakeResend(), env: { ...env, ...overrides } });
  return fakeResend.last[0];
};

test('un ticket nuevo va al equipo de Clarity con el enlace a Tickets', async () => {
  const mail = await send('created');
  assert.deepEqual(mail.to, ['equipo@clarity.test', 'otro@clarity.test']);
  assert.equal(mail.subject, 'Nuevo ticket: Cupo <b>');
  assert.match(mail.html, /https:\/\/app\.test\/developer\/tickets/);
  assert.doesNotMatch(mail.html, /<b>/);
});

test('la respuesta de la persona va al equipo con su mensaje', async () => {
  const mail = await send('customer_reply', { message: 'Sigue igual', authorName: 'Ana' });
  assert.deepEqual(mail.to, ['equipo@clarity.test', 'otro@clarity.test']);
  assert.match(mail.html, /Sigue igual/);
});

test('la respuesta del equipo va a quien abrió el ticket y lo manda a Soporte', async () => {
  const mail = await send('team_update', { message: 'Listo, ampliamos el cupo' });
  assert.deepEqual(mail.to, ['ana@acme.test']);
  assert.match(mail.html, /completado/);
  assert.match(mail.html, /Listo, ampliamos el cupo/);
  assert.match(mail.html, /https:\/\/app\.test\/admin\/soporte/);
});

test('sin destinatario no envía nada', async t => {
  t.mock.method(console, 'warn', () => {});
  fakeResend.last = [];
  await notifyTicketEvent({ kind: 'created', ticket }, { resend: fakeResend(), env: {} });
  assert.equal(fakeResend.last.length, 0);
});

test('los tres correos de tickets aparecen en el catálogo de Configuración', () => {
  const ids = describeEmails({ env: {} }).map(email => email.id);
  for (const id of ['ticket_created', 'ticket_customer_reply', 'ticket_team_update']) assert.ok(ids.includes(id), id);
});
