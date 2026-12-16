import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const fakeServices = vi.hoisted(() => ({
  adminService: {
    overview: vi.fn(async () => ({ ok: 'overview' })), listQueue: vi.fn(async () => ({ ok: 'queue' })), listEvents: vi.fn(async () => [{ id: 1 }]),
    setAutoPublish: vi.fn(async () => ({ enabled: false })), flagQuestion: vi.fn(async () => ({ flagged: true })),
    getBankDetail: vi.fn(async () => ({ ok: 'detail' })), regenerateBank: vi.fn(async () => ({ action: 'enqueued' })),
  },
  bankService: { requestBankGeneration: vi.fn(async () => ({ results: [] })), retireBank: vi.fn(async () => ({ jobsCancelled: 0 })) },
}));
vi.mock('../../services/diagnostic/banks/index.js', () => ({ getBankServices: () => fakeServices }));

const COMPANY = '11111111-1111-4111-8111-111111111111';
const BANK = '22222222-2222-4222-8222-222222222222';
const QUESTION = '33333333-3333-4333-8333-333333333333';
const base = '/api/laboratory/banks';

const ENDPOINTS = [
  ['get', `${base}/companies/${COMPANY}/overview`],
  ['post', `${base}/companies/${COMPANY}/generate`],
  ['get', `${base}/companies/${COMPANY}/queue`],
  ['get', `${base}/companies/${COMPANY}/events`],
  ['put', `${base}/companies/${COMPANY}/auto-publish`],
  ['get', `${base}/${BANK}`],
  ['post', `${base}/${BANK}/retire`],
  ['post', `${base}/${BANK}/regenerate`],
  ['post', `${base}/questions/${QUESTION}/flag`],
];
// Cada llamada lleva su propia llave: el middleware de idempotencia repetiría la respuesta de una petición idéntica reciente.
const send = (method, path, body = {}) => request(app)[method](path).set('Idempotency-Key', randomUUID()).send(body);
const calls = () => Object.values(fakeServices).flatMap((group) => Object.values(group)).reduce((total, spy) => total + spy.mock.calls.length, 0);

beforeEach(() => {
  Object.values(fakeServices).forEach((group) => Object.values(group).forEach((spy) => spy.mockClear()));
});

describe('bancos de preguntas: solo el equipo de Clarity', () => {
  it.each(ENDPOINTS)('%s %s responde 401 sin sesión', async (method, path) => {
    state.auth = null;
    expect((await send(method, path)).status).toBe(401);
    expect(calls()).toBe(0);
  });

  it.each(ENDPOINTS)('%s %s responde 403 a un empleado, a un administrador de empresa y a un proveedor', async (method, path) => {
    for (const as of [authAs.employee, authAs.companyAdmin, authAs.provider]) {
      as();
      expect((await send(method, path, { reason: 'motivo válido', enabled: false })).status).toBe(403);
    }
    expect(calls()).toBe(0);
  });
});

describe('bancos de preguntas: validación', () => {
  beforeEach(() => authAs.admin());

  it.each([
    ['get', `${base}/companies/no-es-uuid/overview`, 'INVALID_COMPANY_ID'],
    ['post', `${base}/companies/no-es-uuid/generate`, 'INVALID_COMPANY_ID', {}],
    ['get', `${base}/no-es-uuid`, 'INVALID_BANK_ID'],
    ['post', `${base}/no-es-uuid/retire`, 'INVALID_BANK_ID'],
    ['post', `${base}/questions/no-es-uuid/flag`, 'INVALID_QUESTION_ID'],
  ])('%s %s rechaza un identificador inválido', async (method, path, code, body = { reason: 'motivo válido' }) => {
    const res = await send(method, path, body);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(code);
    expect(calls()).toBe(0);
  });

  it.each([
    ['post', `${base}/companies/${COMPANY}/generate`, { positionKeys: [] }],
    ['post', `${base}/companies/${COMPANY}/generate`, { positionKeys: 'contador' }],
    ['post', `${base}/companies/${COMPANY}/generate`, { positionKeys: ['x'.repeat(121)] }],
    ['post', `${base}/companies/${COMPANY}/generate`, { companyId: 'otra', positionKeys: ['a'] }],
    ['post', `${base}/${BANK}/retire`, {}],
    ['post', `${base}/${BANK}/retire`, { reason: 'x'.repeat(401) }],
    ['post', `${base}/${BANK}/retire`, { reason: 'ok', retiredBy: 'otro' }],
    ['post', `${base}/${BANK}/regenerate`, { reason: 5 }],
    ['post', `${base}/questions/${QUESTION}/flag`, { reason: 'ok', flaggedBy: 'otro' }],
    ['put', `${base}/companies/${COMPANY}/auto-publish`, {}],
    ['put', `${base}/companies/${COMPANY}/auto-publish`, { enabled: 'false' }],
  ])('%s %s rechaza un cuerpo inválido: %j', async (method, path, body) => {
    const res = await send(method, path, body);
    expect(res.status).toBe(400);
    expect(calls()).toBe(0);
  });
});

describe('bancos de preguntas: funcionamiento', () => {
  beforeEach(() => authAs.admin());

  it('pedir bancos usa el actor de la sesión y el origen del botón, nunca lo que mande el cliente', async () => {
    const res = await send('post', `${base}/companies/${COMPANY}/generate`, { positionKeys: ['contador'] });
    expect(res.status).toBe(200);
    expect(fakeServices.bankService.requestBankGeneration).toHaveBeenCalledWith({ companyId: COMPANY, positionKeys: ['contador'], requestedBy: 'u_dev', requestedVia: 'bulk_button' });
  });

  it('sin lista de cargos se piden todos', async () => {
    await send('post', `${base}/companies/${COMPANY}/generate`, {});
    expect(fakeServices.bankService.requestBankGeneration.mock.calls[0][0].positionKeys).toBeNull();
  });

  it('retirar, regenerar, marcar y pausar pasan quién lo hace desde la sesión', async () => {
    await send('post', `${base}/${BANK}/retire`, { reason: 'Cargo mal escrito' });
    expect(fakeServices.bankService.retireBank).toHaveBeenCalledWith({ bankId: BANK, retiredBy: 'u_dev', reason: 'Cargo mal escrito' });
    await send('post', `${base}/${BANK}/regenerate`, {});
    expect(fakeServices.adminService.regenerateBank).toHaveBeenCalledWith({ bankId: BANK, requestedBy: 'u_dev', reason: undefined });
    await send('post', `${base}/questions/${QUESTION}/flag`, { reason: 'Es ambigua' });
    expect(fakeServices.adminService.flagQuestion).toHaveBeenCalledWith({ questionId: QUESTION, flaggedBy: 'u_dev', reason: 'Es ambigua' });
    await send('put', `${base}/companies/${COMPANY}/auto-publish`, { enabled: false, reason: 'Revisar' });
    expect(fakeServices.adminService.setAutoPublish).toHaveBeenCalledWith({ companyId: COMPANY, enabled: false, reason: 'Revisar', actorId: 'u_dev' });
  });

  it('el registro entrega los filtros como texto acotado y devuelve la lista dentro de "events"', async () => {
    const res = await request(app).get(`${base}/companies/${COMPANY}/events?action=bank_ready&limit=5&since=${'x'.repeat(100)}`);
    expect(res.body).toEqual({ events: [{ id: 1 }] });
    expect(fakeServices.adminService.listEvents).toHaveBeenCalledWith({ companyId: COMPANY, action: 'bank_ready', since: undefined, limit: '5' });
  });

  it('un error de negocio llega con su código y uno inesperado no filtra detalles', async () => {
    fakeServices.adminService.getBankDetail.mockRejectedValueOnce(Object.assign(new Error('No encontramos ese banco.'), { status: 404, code: 'BANK_NOT_FOUND' }));
    const missing = await request(app).get(`${base}/${BANK}`);
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'No encontramos ese banco.', code: 'BANK_NOT_FOUND' });

    fakeServices.adminService.getBankDetail.mockRejectedValueOnce(new Error('connection refused postgres://secret'));
    const crashed = await request(app).get(`${base}/${BANK}`);
    expect(crashed.status).toBe(500);
    expect(JSON.stringify(crashed.body)).not.toMatch(/postgres|secret/);
  });
});
