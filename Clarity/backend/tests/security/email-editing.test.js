import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { invalidateEmailOverrides } from '../../services/email/emailOverrides.js';
import { buildInvitationEmail, INVITATION_TEXTS } from '../../services/email/invitationEmail.js';
import { buildTicketTeamUpdateEmail, TICKET_TEAM_UPDATE_TEXTS } from '../../services/email/ticketEmails.js';
import { fillText, inlineHtml, paragraphsHtml, placeholdersIn, resolveTexts, subjectText } from '../../services/email/emailTexts.js';
import { sendInvitationEmail } from '../../services/invitationEmailService.js';
import { authAs, hasOp, queriesOn, state } from '../helpers/fakes.js';

const upsertedRow = () => queriesOn('email_templates', 'upsert').at(-1).ops.find(([op]) => op === 'upsert')[1][0];

beforeEach(() => {
  invalidateEmailOverrides();
  authAs.admin();
  state.tables.email_templates = { data: [], error: null };
});

describe('textos de los correos: utilidades', () => {
  it('sustituye los datos, escapa el HTML y respeta la negrita', () => {
    const html = inlineHtml('**{{name}}** dijo: {{text}}', { name: 'Ana <b>', text: '<script>alert(1)</script>' });
    expect(html).toBe('<strong>Ana &lt;b&gt;</strong> dijo: &lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('unos asteriscos sin pareja no ponen negrita', () => {
    expect(inlineHtml('hola **mundo', {})).toBe('hola mundo');
  });

  it('un dato que trae ** no puede generar negrita', () => {
    expect(inlineHtml('Hola {{name}}', { name: '**x**' })).toBe('Hola **x**');
  });

  it('el asunto queda en una sola línea aunque el dato traiga saltos', () => {
    expect(subjectText('Ticket: {{title}}', { title: 'a\r\nBcc: x@evil.test' })).not.toMatch(/[\r\n]/);
  });

  it('separa párrafos por líneas en blanco y no deja una coma suelta si falta el nombre', () => {
    expect(paragraphsHtml('Uno\n\nDos', {}).match(/<p /g)).toHaveLength(2);
    expect(fillText('Hola {{name}},', { name: '' })).toBe('Hola,');
  });

  it('detecta los datos que usa un texto y mezcla editado con original', () => {
    expect(placeholdersIn('{{a}} y {{ b }}')).toEqual(['a', 'b']);
    expect(resolveTexts({ subject: 'S', intro: 'I' }, { subject: 'Editado' })).toEqual({ subject: 'Editado', intro: 'I' });
  });
});

describe('correos construidos con textos editados', () => {
  const data = { userName: 'Ana <script>', companyName: 'Acme', acceptUrl: 'https://x.test/a?t=1', logoSrc: 'cid:logo' };

  it('sin editar, el correo es el original', () => {
    const { subject, html } = buildInvitationEmail(data);
    expect(subject).toBe('Te invitaron a Acme en Clarity Learning');
    expect(html).toContain('Has sido invitado a formar parte de Acme en Clarity Learning.');
  });

  it('con textos editados usa los nuevos y escapa lo que viene de los datos', () => {
    const texts = { subject: 'Bienvenida a {{companyName}}', heading: 'Únete', intro: 'Hola {{userName}}, te esperamos.' };
    const { subject, html } = buildInvitationEmail({ ...data, texts });
    expect(subject).toBe('Bienvenida a Acme');
    expect(html).toContain('Únete');
    expect(html).toContain('Hola Ana &lt;script&gt;, te esperamos.');
    expect(html).not.toContain('<script>');
  });

  it('el aviso al equipo cambia de frase según el estado del ticket', () => {
    const base = { title: 'Login', recipientName: 'Ana', logoSrc: 'cid:logo', texts: TICKET_TEAM_UPDATE_TEXTS };
    expect(buildTicketTeamUpdateEmail({ ...base, status: 'resolved' }).html).toContain('marcó tu ticket como completado');
    expect(buildTicketTeamUpdateEmail({ ...base, status: 'closed' }).html).toContain('quedó cerrado');
  });

  it('el envío usa los textos que se le indican y no las originales', async () => {
    const send = vi.fn(async () => ({ data: { id: 'e1' }, error: null }));
    await sendInvitationEmail(
      { to: 'ana@x.test', userName: 'Ana', companyName: 'Acme', acceptUrl: 'https://x.test' },
      { resend: { emails: { send } }, env: {}, texts: { ...INVITATION_TEXTS, subject: 'Asunto propio {{companyName}}' } }
    );
    expect(send.mock.calls[0][0].subject).toBe('Asunto propio Acme');
  });

  it('si no se pueden leer los textos editados el correo sale con los originales', async () => {
    state.tables.email_templates = { data: null, error: { message: 'tabla no existe' } };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const send = vi.fn(async () => ({ data: { id: 'e1' }, error: null }));
    await sendInvitationEmail({ to: 'ana@x.test', userName: 'Ana', companyName: 'Acme', acceptUrl: 'https://x.test' }, { resend: { emails: { send } }, env: {} });
    expect(send.mock.calls[0][0].subject).toBe('Te invitaron a Acme en Clarity Learning');
  });
});

describe('editar los correos desde Settings', () => {
  it('el listado trae el texto original, el vigente y si está editado', async () => {
    state.tables.email_templates = { data: [{ email_id: 'invitation', subject: 'Hola {{userName}}', heading: null, intro: null, outro: null }], error: null };
    const res = await request(app).get('/api/templates');
    expect(res.status).toBe(200);
    const invitation = res.body.find((email) => email.id === 'invitation');
    const other = res.body.find((email) => email.id === 'ticket_created');
    expect(invitation.customized).toBe(true);
    expect(invitation.defaults.subject).toBe('Te invitaron a {{companyName}} en Clarity Learning');
    expect(invitation.texts.subject).toBe('Hola {{userName}}');
    expect(invitation.subject).toBe('Hola Ana Pérez');
    expect(other.customized).toBe(false);
  });

  it('guarda solo los campos que cambiaron respecto al original', async () => {
    const res = await request(app).put('/api/templates/invitation').send({
      subject: 'Bienvenido a {{companyName}}',
      heading: INVITATION_TEXTS.heading,
      intro: INVITATION_TEXTS.intro,
    });
    expect(res.status).toBe(200);
    expect(upsertedRow()).toMatchObject({ email_id: 'invitation', subject: 'Bienvenido a {{companyName}}', heading: null, intro: null, outro: null, updated_by: 'u_dev' });
  });

  it('si todo queda igual al original no guarda nada y limpia lo editado', async () => {
    await request(app).put('/api/templates/invitation').send({ subject: INVITATION_TEXTS.subject, heading: INVITATION_TEXTS.heading, intro: INVITATION_TEXTS.intro });
    expect(queriesOn('email_templates', 'upsert')).toHaveLength(0);
    expect(queriesOn('email_templates', 'delete')).toHaveLength(1);
  });

  it('restaurar borra lo editado de ese correo', async () => {
    const res = await request(app).delete('/api/templates/invitation');
    expect(res.status).toBe(200);
    const [query] = queriesOn('email_templates', 'delete');
    expect(query.ops.some(([op, args]) => op === 'eq' && args[0] === 'email_id' && args[1] === 'invitation')).toBe(true);
  });

  it.each([
    ['un dato que no existe en ese correo', { subject: 'Hola {{nombreInventado}}', heading: 'T', intro: 'I' }, /nombreInventado/],
    ['el asunto vacío', { subject: '  ', heading: 'T', intro: 'I' }, /asunto/i],
    ['el asunto con salto de línea', { subject: 'Hola\nBcc: x@evil.test', heading: 'T', intro: 'I' }, /una sola línea/],
    ['el título con salto de línea', { subject: 'S', heading: 'A\nB', intro: 'I' }, /una sola línea/],
    ['un asunto larguísimo', { subject: 'x'.repeat(201), heading: 'T', intro: 'I' }, /200/],
    ['el mensaje principal vacío', { subject: 'S', heading: 'T', intro: '' }, /mensaje principal/i],
  ])('rechaza %s', async (_label, body, message) => {
    const res = await request(app).put('/api/templates/invitation').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
    expect(queriesOn('email_templates', 'upsert')).toHaveLength(0);
  });

  it('un correo con mensaje final lo exige; uno sin él lo ignora', async () => {
    const withOutro = await request(app).put('/api/templates/cargo_conflict').send({ subject: 'S', heading: 'T', intro: 'I', outro: '' });
    expect(withOutro.status).toBe(400);
    const withoutOutro = await request(app).put('/api/templates/invitation').send({ subject: 'S', heading: 'T', intro: 'I', outro: 'ignorado' });
    expect(withoutOutro.status).toBe(200);
    expect(upsertedRow()).not.toHaveProperty('outro', 'ignorado');
  });

  it('un correo que no existe responde 404', async () => {
    expect((await request(app).put('/api/templates/inventado').send({ subject: 'S', heading: 'T', intro: 'I' })).status).toBe(404);
    expect((await request(app).delete('/api/templates/inventado')).status).toBe(404);
  });

  it('si la base no guarda, responde un error general sin filtrar el detalle', async () => {
    state.tables.email_templates = (record) => (hasOp(record, 'upsert') ? { data: null, error: { code: 'XX000', message: 'detalle interno' } } : { data: [], error: null });
    const res = await request(app).put('/api/templates/invitation').send({ subject: 'Otro {{companyName}}', heading: 'T', intro: 'I' });
    expect(res.status).toBe(500);
    expect(res.body.error).not.toContain('detalle interno');
  });

  it('solo el equipo de Clarity edita los correos', async () => {
    const body = { subject: 'S', heading: 'T', intro: 'I' };
    authAs.employee();
    state.adminMemberships = [];
    expect((await request(app).put('/api/templates/invitation').send(body)).status).toBe(403);
    expect((await request(app).delete('/api/templates/invitation')).status).toBe(403);
    authAs.companyAdmin();
    state.adminMemberships = [];
    expect((await request(app).put('/api/templates/invitation').send(body)).status).toBe(403);
    expect(queriesOn('email_templates', 'upsert')).toHaveLength(0);
  });

  it('el correo de prueba usa los textos editados', async () => {
    state.tables.email_templates = { data: [{ email_id: 'invitation', subject: 'Asunto editado', heading: null, intro: null, outro: null }], error: null };
    const send = vi.fn(async () => ({ data: { id: 'e1' }, error: null }));
    const { sendCatalogTestEmail } = await import('../../services/email/emailCatalog.js');
    const { loadEmailOverrides } = await import('../../services/email/emailOverrides.js');
    await sendCatalogTestEmail({ id: 'invitation', to: 'a@client.test' }, { resend: { emails: { send } }, env: {}, overrides: await loadEmailOverrides() });
    expect(send.mock.calls[0][0].subject).toBe('[PRUEBA] Asunto editado');
  });
});

describe('vista previa y prueba con borrador', () => {
  it('la vista previa muestra el borrador sin guardar nada', async () => {
    const res = await request(app).post('/api/templates/invitation/preview').send({ subject: 'Borrador para {{userName}}', heading: 'Título <b>nuevo</b>', intro: 'Hola {{userName}}' });
    expect(res.status).toBe(200);
    expect(res.body.subject).toBe('Borrador para Ana Pérez');
    expect(res.body.html).toContain('Título &lt;b&gt;nuevo&lt;/b&gt;');
    expect(queriesOn('email_templates', 'upsert')).toHaveLength(0);
  });

  it('un campo vacío o a medio escribir usa el original en vez de fallar', async () => {
    const res = await request(app).post('/api/templates/invitation/preview').send({ subject: '', intro: 'Hola {{noExiste}}' });
    expect(res.status).toBe(200);
    expect(res.body.subject).toBe('Te invitaron a ClarityLearning en Clarity Learning');
  });

  it('la vista previa de un correo que no existe responde 404 y exige ser del equipo', async () => {
    expect((await request(app).post('/api/templates/inventado/preview').send({})).status).toBe(404);
    authAs.employee();
    state.adminMemberships = [];
    expect((await request(app).post('/api/templates/invitation/preview').send({})).status).toBe(403);
  });

  it('el correo de prueba con borrador envía el borrador y lo valida a fondo', async () => {
    const send = vi.fn(async () => ({ data: { id: 'e1' }, error: null }));
    const { sendCatalogTestEmail } = await import('../../services/email/emailCatalog.js');
    const draft = { subject: 'Borrador {{companyName}}', heading: INVITATION_TEXTS.heading, intro: INVITATION_TEXTS.intro };
    await sendCatalogTestEmail({ id: 'invitation', to: 'a@client.test', texts: draft }, { resend: { emails: { send } }, env: {} });
    expect(send.mock.calls[0][0].subject).toBe('[PRUEBA] Borrador ClarityLearning');
    await expect(sendCatalogTestEmail({ id: 'invitation', to: 'a@client.test', texts: { ...draft, subject: '{{inventado}}' } }, { resend: { emails: { send } }, env: {} })).rejects.toThrow(/inventado/);
  });
});
