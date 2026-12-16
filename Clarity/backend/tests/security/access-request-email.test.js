import { describe, expect, it, vi } from 'vitest';
import { accessRequestRecipients, notifyAccessRequest } from '../../services/accessRequestNotifier.js';
import { ACCESS_REQUEST_TEXTS, buildAccessRequestEmail } from '../../services/email/accessRequestEmail.js';

const request = {
  name: 'Ana Pérez', role: 'RRHH', email: 'ana@empresa.co', phone: '', company: 'ACME', size: '51 a 200', country: 'Colombia',
  interests: ['Seguimiento y reportes'], message: 'Hola', consentAt: '15 de diciembre de 2026, 10:00 a. m.',
};
const fakeResend = () => ({ emails: { send: vi.fn(async () => ({ error: null })) } });
const env = { RESEND_FROM_EMAIL: 'Clarity <hola@clarity.test>', CLARITY_NOTIFICATIONS_EMAIL: 'equipo@clarity.test' };

describe('aviso de solicitud de acceso', () => {
  it('va a ACCESS_REQUESTS_EMAIL y, si está vacío, a CLARITY_NOTIFICATIONS_EMAIL', () => {
    expect(accessRequestRecipients({ ACCESS_REQUESTS_EMAIL: 'ventas@clarity.test, otro@clarity.test', CLARITY_NOTIFICATIONS_EMAIL: 'equipo@clarity.test' }))
      .toEqual(['ventas@clarity.test', 'otro@clarity.test']);
    expect(accessRequestRecipients({ ACCESS_REQUESTS_EMAIL: '  ', CLARITY_NOTIFICATIONS_EMAIL: 'equipo@clarity.test' })).toEqual(['equipo@clarity.test']);
    expect(accessRequestRecipients({})).toEqual([]);
  });

  it('sale marcado como importante, con "responder" a la persona y el asunto con empresa y tamaño', async () => {
    const resend = fakeResend();
    await notifyAccessRequest(request, { resend, env, texts: ACCESS_REQUEST_TEXTS });
    const sent = resend.emails.send.mock.calls[0][0];
    expect(sent).toMatchObject({
      from: 'Clarity <hola@clarity.test>', to: ['equipo@clarity.test'], replyTo: 'ana@empresa.co',
      subject: 'Nueva solicitud de acceso: ACME · 51 a 200 colaboradores',
      headers: { Importance: 'high', 'X-Priority': '1' },
    });
  });

  it('sin destinatario no intenta enviar y lo deja en el registro', async () => {
    const resend = fakeResend();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await notifyAccessRequest(request, { resend, env: {}, texts: ACCESS_REQUEST_TEXTS });
    expect(resend.emails.send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it('si Resend devuelve error, lo lanza (quien llama lo registra)', async () => {
    const resend = { emails: { send: vi.fn(async () => ({ error: { message: 'dominio sin verificar' } })) } };
    await expect(notifyAccessRequest(request, { resend, env, texts: ACCESS_REQUEST_TEXTS })).rejects.toThrow('dominio sin verificar');
  });

  it('escapa lo que escribió la persona y no permite saltos de línea en el asunto', () => {
    const { subject, html } = buildAccessRequestEmail({
      ...request, company: 'ACME\r\nBcc: todos@spam.co', message: '<script>alert(1)</script>', name: '<b>Ana</b>', logoSrc: 'cid:logo',
    });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Ana</b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('muestra "No indicó" cuando falta el teléfono o los intereses', () => {
    const { html } = buildAccessRequestEmail({ ...request, phone: '', interests: [], logoSrc: 'cid:logo' });
    expect(html.match(/No indicó/g)).toHaveLength(2);
  });
});
