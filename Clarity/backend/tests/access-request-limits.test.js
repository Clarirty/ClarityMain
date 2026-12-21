import { describe, expect, it, vi } from 'vitest';
import { clientIp, handleAccessRequest } from '../services/accessRequestHttp.js';
import { createAccessRequestService, HOURLY_LIMIT } from '../services/accessRequestService.js';
import { createWindowLimiter } from '../utils/windowLimiter.js';

const valid = {
  name: 'Ana Torres', role: 'Gerente', email: 'ana@empresa.co', company: 'Empresa', size: '51 a 200', country: 'Colombia',
  interests: ['Diagnóstico de competencias'], consent: true,
};
const send = (extra = {}) => ({ method: 'POST', headers: { host: 'clarity.test' }, body: valid, ip: '1.1.1.1', ...extra });

describe('createWindowLimiter', () => {
  it('permite hasta el tope y avisa cuánto falta; la ventana se libera con el tiempo', () => {
    let clock = 0;
    const limiter = createWindowLimiter({ limit: 2, windowMs: 1000, now: () => clock });
    expect(limiter.retryAfter('a')).toBe(0);
    limiter.hit('a'); clock = 100; limiter.hit('a');
    expect(limiter.retryAfter('a')).toBe(1);
    expect(limiter.retryAfter('b')).toBe(0);
    clock = 1001;
    expect(limiter.retryAfter('a')).toBe(0);
  });

  it('no crece sin límite: al llegar al máximo de claves olvida la más antigua', () => {
    const limiter = createWindowLimiter({ limit: 1, windowMs: 1000, now: () => 0, maxKeys: 2 });
    limiter.hit('a'); limiter.hit('b'); limiter.hit('c');
    expect(limiter.retryAfter('a')).toBe(0);
    expect(limiter.retryAfter('c')).toBeGreaterThan(0);
  });
});

describe('handleAccessRequest: tope por IP', () => {
  it('la solicitud sexta desde la misma IP recibe 429 con Retry-After y no se guarda', async () => {
    const service = { submit: vi.fn().mockResolvedValue(undefined) };
    const limiter = createWindowLimiter({ limit: 5, windowMs: 3_600_000 });
    for (let i = 0; i < 5; i += 1) expect((await handleAccessRequest(send(), { service, limiter })).status).toBe(201);
    const blocked = await handleAccessRequest(send(), { service, limiter });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['Retry-After'])).toBeGreaterThan(0);
    expect(blocked.body.error).toMatch(/Intente de nuevo en un rato/);
    expect(service.submit).toHaveBeenCalledTimes(5);
  });

  it('otra IP sigue pudiendo enviar', async () => {
    const service = { submit: vi.fn().mockResolvedValue(undefined) };
    const limiter = createWindowLimiter({ limit: 1, windowMs: 3_600_000 });
    await handleAccessRequest(send(), { service, limiter });
    expect((await handleAccessRequest(send(), { service, limiter })).status).toBe(429);
    expect((await handleAccessRequest(send({ ip: '2.2.2.2' }), { service, limiter })).status).toBe(201);
  });

  it('los envíos inválidos o fallidos no gastan el cupo', async () => {
    const limiter = createWindowLimiter({ limit: 1, windowMs: 3_600_000 });
    const failing = { submit: vi.fn().mockRejectedValue(new Error('db caída')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await handleAccessRequest(send({ body: { ...valid, email: 'mal' } }), { service: failing, limiter })).status).toBe(400);
    expect((await handleAccessRequest(send(), { service: failing, limiter })).status).toBe(500);
    spy.mockRestore();
    const ok = { submit: vi.fn().mockResolvedValue(undefined) };
    expect((await handleAccessRequest(send(), { service: ok, limiter })).status).toBe(201);
  });

  it('sin limiter o sin IP se comporta como antes', async () => {
    const service = { submit: vi.fn().mockResolvedValue(undefined) };
    expect((await handleAccessRequest(send(), { service })).status).toBe(201);
    const limiter = createWindowLimiter({ limit: 1, windowMs: 3_600_000 });
    for (let i = 0; i < 3; i += 1) expect((await handleAccessRequest(send({ ip: undefined }), { service, limiter })).status).toBe(201);
  });

  it('un 429 del servicio (tope total por hora) llega como 429', async () => {
    const busy = Object.assign(new Error('Recibimos muchas solicitudes en poco tiempo.'), { status: 429, code: 'ACCESS_REQUESTS_BUSY' });
    const result = await handleAccessRequest(send(), { service: { submit: vi.fn().mockRejectedValue(busy) } });
    expect(result.status).toBe(429);
    expect(result.body.error).toMatch(/muchas solicitudes/);
  });
});

describe('createAccessRequestService: tope total por hora', () => {
  // La consulta de duplicados filtra por correo (eq) y no encuentra nada; la del tope total no filtra y cuenta lo reciente.
  const dbWith = (recent, inserted) => ({
    from: () => {
      let byEmail = false;
      const query = {
        select: () => query,
        eq: () => { byEmail = true; return query; },
        gte: () => query,
        limit: async (n) => ({ data: byEmail ? [] : recent.slice(0, n), error: null }),
        insert: async (payload) => { inserted.push(payload); return { error: null }; },
      };
      return query;
    },
  });
  const form = { name: 'Ana', role: 'RRHH', email: 'nueva@empresa.co', company: 'ACME', size: '1 a 50', country: 'Colombia', interests: [], consent: true };
  const rows = (count) => Array.from({ length: count }, (_, i) => ({ id: i }));

  it('con el tope alcanzado rechaza con 429 y no guarda nada', async () => {
    const inserted = [];
    const service = createAccessRequestService({ db: dbWith(rows(HOURLY_LIMIT), inserted), notify: vi.fn() });
    await expect(service.submit(form)).rejects.toMatchObject({ status: 429, code: 'ACCESS_REQUESTS_BUSY' });
    expect(inserted).toHaveLength(0);
  });

  it('por debajo del tope guarda con normalidad', async () => {
    const inserted = [];
    const service = createAccessRequestService({ db: dbWith(rows(HOURLY_LIMIT - 1), inserted), notify: vi.fn() });
    await service.submit(form);
    expect(inserted).toHaveLength(1);
  });

  it('el campo trampa no consulta ni gasta nada', async () => {
    const inserted = [];
    const service = createAccessRequestService({ db: dbWith(rows(HOURLY_LIMIT), inserted), notify: vi.fn() });
    await expect(service.submit({ ...form, website: 'https://spam.test' })).resolves.toBeUndefined();
    expect(inserted).toHaveLength(0);
  });
});

describe('clientIp', () => {
  it('prefiere la cabecera de Vercel, luego x-forwarded-for (la primera) y luego el socket', () => {
    expect(clientIp({ 'x-vercel-forwarded-for': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' }, '127.0.0.1')).toBe('9.9.9.9');
    expect(clientIp({ 'x-forwarded-for': '1.1.1.1, 10.0.0.1' }, '127.0.0.1')).toBe('1.1.1.1');
    expect(clientIp({}, '127.0.0.1')).toBe('127.0.0.1');
    expect(clientIp({})).toBeUndefined();
  });
});
