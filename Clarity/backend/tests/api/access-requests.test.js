import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { queriesOn, state } from '../helpers/fakes.js';

const notifier = vi.hoisted(() => ({ notifyAccessRequest: vi.fn(async () => undefined) }));
vi.mock('../../services/accessRequestNotifier.js', () => notifier);

const { default: app } = await import('../../app.js');
const { createAccessRequestService, CONSENT_VERSION } = await import('../../services/accessRequestService.js');
const { fakeSupabase } = await import('../helpers/fakes.js');

const valid = (extra = {}) => ({
  name: 'Ana Pérez', role: 'Directora de talento humano', email: 'Ana@Empresa.co', phone: '', company: 'ACME',
  size: '51 a 200', country: 'Colombia', interests: ['Seguimiento y reportes'], message: '', consent: true, website: '', ...extra,
});
const post = (body) => request(app).post('/api/access-requests').send(body);
// Lo que se guardó (el servicio inserta un solo objeto).
const insertedPayload = (table) => queriesOn(table, 'insert')[0]?.ops.find(([name]) => name === 'insert')[1][0] ?? null;
// Sin repetidos recientes: la consulta de duplicados no encuentra nada y el insert funciona.
const noRepeats = () => { state.tables.access_requests = { data: [], error: null }; };

// Cada archivo de pruebas tiene su propio tope por IP (5 por hora): aquí van 3 peticiones a la ruta.
describe('POST /api/access-requests', () => {
  it('sin sesión guarda la solicitud, avisa al equipo y responde 201 sin devolver datos', async () => {
    noRepeats();
    const res = await post(valid());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true });
    expect(insertedPayload('access_requests')).toMatchObject({
      name: 'Ana Pérez', job_title: 'Directora de talento humano', email: 'ana@empresa.co', phone: null,
      company: 'ACME', company_size: '51 a 200', interests: ['Seguimiento y reportes'], message: null, consent_version: CONSENT_VERSION,
    });
    await vi.waitFor(() => expect(notifier.notifyAccessRequest).toHaveBeenCalledWith(expect.objectContaining({ email: 'ana@empresa.co', company: 'ACME' })));
  });

  it('rechaza datos inválidos con el error de cada campo en español y no guarda nada', async () => {
    const res = await post(valid({ name: '', email: 'no-es-correo', size: '5000', consent: false, interests: ['Otra cosa'] }));
    expect(res.status).toBe(400);
    expect(res.body.fieldErrors).toMatchObject({
      name: 'Escriba su nombre.', email: 'Escriba un correo válido.', size: 'Elija un rango.',
      consent: 'Necesitamos su autorización para contactarle.', interests: 'Elija opciones de la lista.',
    });
    expect(queriesOn('access_requests', 'insert')).toEqual([]);
  });

  it('si un bot llena el campo trampa responde igual (201) pero no guarda ni avisa', async () => {
    notifier.notifyAccessRequest.mockClear();
    const res = await post(valid({ email: 'bot@spam.co', website: 'https://spam.example' }));
    expect(res.status).toBe(201);
    expect(state.queries).toEqual([]);
    expect(notifier.notifyAccessRequest).not.toHaveBeenCalled();
  });
});

describe('servicio de solicitudes de acceso', () => {
  const base = { name: 'Ana', role: 'RRHH', email: 'ana@empresa.co', phone: '', company: 'ACME', size: '1 a 50', country: 'Colombia', interests: [], message: '', consent: true, website: '' };

  it('el mismo correo dentro de 24 h no crea otra fila ni repite el aviso', async () => {
    const notify = vi.fn();
    state.tables.access_requests = { data: [{ id: 'anterior' }], error: null };
    await createAccessRequestService({ db: fakeSupabase, notify, now: () => new Date('2026-12-15T15:00:00Z') }).submit(base);
    const [lookup] = queriesOn('access_requests', 'select');
    expect(lookup.ops).toContainEqual(['eq', ['email', 'ana@empresa.co']]);
    expect(lookup.ops).toContainEqual(['gte', ['created_at', '2026-12-14T15:00:00.000Z']]);
    expect(queriesOn('access_requests', 'insert')).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('guarda cuándo se aceptó la autorización y la envía con fecha legible en el aviso', async () => {
    const notify = vi.fn();
    noRepeats();
    await createAccessRequestService({ db: fakeSupabase, notify, now: () => new Date('2026-12-15T15:00:00Z') }).submit(base);
    expect(insertedPayload('access_requests')).toMatchObject({ consent_at: '2026-12-15T15:00:00.000Z', consent_version: CONSENT_VERSION });
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(expect.objectContaining({ consentAt: expect.stringContaining('15 de diciembre de 2026') })));
    expect(notify.mock.calls[0][0]).not.toHaveProperty('website');
  });

  it('si el aviso falla, la solicitud igual queda guardada y no se lanza el error', async () => {
    const notify = vi.fn(async () => { throw new Error('Resend caído'); });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    noRepeats();
    await expect(createAccessRequestService({ db: fakeSupabase, notify }).submit(base)).resolves.toBeUndefined();
    expect(insertedPayload('access_requests')).not.toBeNull();
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
  });

  it('si la base falla, el error sube (la ruta responde 500 con un mensaje general)', async () => {
    state.tables.access_requests = { data: null, error: new Error('relation "access_requests" does not exist') };
    await expect(createAccessRequestService({ db: fakeSupabase, notify: vi.fn() }).submit(base)).rejects.toThrow('does not exist');
  });
});
