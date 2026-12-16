import { beforeEach, describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => []);

vi.mock('../../config/resend.js', () => ({
  getFromEmail: () => 'Clarity <no-reply@clarity.test>',
  getResendClient: () => ({
    emails: {
      send: async (payload) => {
        sent.push(payload);
        return { data: { id: 'email_1' }, error: null };
      },
    },
  }),
}));

const { sendCargoConflictEmail } = await import('../../services/cargoConflictEmailService.js');
const { sendInvitationEmail } = await import('../../services/invitationEmailService.js');
const { sendCatalogTestEmail } = await import('../../services/email/emailCatalog.js');

beforeEach(() => {
  sent.length = 0;
  process.env.CLARITY_NOTIFICATIONS_EMAIL = 'notificaciones@clarity.test';
});

const PAYLOADS = {
  script: '<script>alert(1)</script>',
  image: '<img src=x onerror=alert(1)>',
  link: '<a href="https://evil.test/login">Confirma tu cuenta</a>',
};

describe('H-09 correo de cargo en conflicto', () => {
  it('escapa el HTML que escribió la persona (cargo, nombre, empresa)', async () => {
    await sendCargoConflictEmail({
      employeeName: PAYLOADS.image,
      employeeEmail: 'ana@client.test',
      companyName: PAYLOADS.script,
      employeeCargo: PAYLOADS.link,
      registeredCargo: 'Analista',
      adminEmail: 'admin@client.test',
    });
    const { html } = sent[0];
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<a href="https://evil.test');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;a href=&quot;https://evil.test/login&quot;&gt;');
  });

  it('el asunto no admite saltos de línea (inyección de cabeceras)', async () => {
    await sendCargoConflictEmail({
      employeeName: 'Ana\r\nBcc: victima@evil.test',
      employeeEmail: 'ana@client.test',
      companyName: 'Empresa',
      employeeCargo: 'Analista',
      registeredCargo: 'Analista',
      adminEmail: 'admin@client.test',
    });
    expect(sent[0].subject).not.toMatch(/[\r\n]/);
  });

  it('conserva los datos legítimos con tildes y apóstrofos', async () => {
    await sendCargoConflictEmail({
      employeeName: 'María Pérez',
      employeeEmail: 'maria@client.test',
      companyName: "O'Brien & Hijos",
      employeeCargo: 'Ingeniera de Datos',
      registeredCargo: 'Analista',
      adminEmail: 'admin@client.test',
    });
    expect(sent[0].html).toContain('María Pérez');
    expect(sent[0].html).toContain('O&#39;Brien &amp; Hijos');
    expect(sent[0].html).toContain('Ingeniera de Datos');
  });
});

describe('H-09 correo de invitación', () => {
  it('escapa el nombre y la empresa que vienen del Excel o del formulario', async () => {
    await sendInvitationEmail({
      to: 'nuevo@client.test',
      userName: PAYLOADS.image,
      companyName: `"><script>alert(1)</script>`,
      acceptUrl: 'https://app.test/accept-invite?token=abc',
    });
    const { html } = sent[0];
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('el enlace de aceptación no puede salirse del atributo href', async () => {
    await sendInvitationEmail({
      to: 'nuevo@client.test',
      userName: 'Ana',
      companyName: 'Empresa',
      acceptUrl: 'https://app.test/accept-invite?token=abc" onmouseover="alert(1)',
    });
    expect(sent[0].html).not.toContain('" onmouseover="');
  });

  it('el asunto no admite saltos de línea', async () => {
    await sendInvitationEmail({
      to: 'nuevo@client.test',
      userName: 'Ana',
      companyName: 'Empresa\r\nBcc: victima@evil.test',
      acceptUrl: 'https://app.test/accept-invite?token=abc',
    });
    expect(sent[0].subject).not.toMatch(/[\r\n]/);
  });

  it('una invitación normal conserva nombre, empresa y enlace', async () => {
    await sendInvitationEmail({
      to: 'nuevo@client.test',
      userName: 'Luis Gómez',
      companyName: 'Acme',
      acceptUrl: 'https://app.test/accept-invite?token=abc123',
    });
    const { html, subject, to } = sent[0];
    expect(html).toContain('Hola Luis Gómez,');
    expect(html).toContain('href="https://app.test/accept-invite?token=abc123"');
    expect(subject).toBe('Te invitaron a Acme en Clarity Learning');
    expect(to).toBe('nuevo@client.test');
  });
});

describe('H-09 correo de prueba del catálogo', () => {
  it('rechaza un destino que no es un correo y no envía nada', async () => {
    await expect(sendCatalogTestEmail({ id: 'invitation', to: 'no es un correo' })).rejects.toMatchObject({ status: 400 });
    expect(sent).toHaveLength(0);
  });

  it('el destino nunca se pone dentro del HTML del correo', async () => {
    await sendCatalogTestEmail({ id: 'invitation', to: '"><script>alert(1)</script>@evil.test' });
    expect(sent[0].html).not.toContain('<script>alert(1)</script>');
  });

  it('un correo que no existe en el catálogo responde 404', async () => {
    await expect(sendCatalogTestEmail({ id: 'no-existe', to: 'ana@client.test' })).rejects.toMatchObject({ status: 404 });
  });
});
