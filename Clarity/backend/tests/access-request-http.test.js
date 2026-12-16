import { describe, expect, it, vi } from 'vitest';
import { handleAccessRequest } from '../services/accessRequestHttp.js';

const valid = {
  name: 'Ana Torres', role: 'Gerente', email: 'ana@empresa.co', company: 'Empresa', size: '51 a 200', country: 'Colombia',
  interests: ['Diagnóstico de competencias'], consent: true,
};
const request = (extra = {}) => ({ method: 'POST', headers: { host: 'clarity.test' }, body: valid, ...extra });

describe('handleAccessRequest', () => {
  it('guarda la solicitud válida y responde 201', async () => {
    const service = { submit: vi.fn().mockResolvedValue(undefined) };
    const result = await handleAccessRequest(request(), { service });
    expect(result).toEqual({ status: 201, body: { ok: true } });
    expect(service.submit).toHaveBeenCalledTimes(1);
  });

  it('rechaza con 400 y dice qué campo falló, sin guardar', async () => {
    const service = { submit: vi.fn() };
    const result = await handleAccessRequest(request({ body: { ...valid, email: 'no-es-correo' } }), { service });
    expect(result.status).toBe(400);
    expect(result.body.fieldErrors.email).toBeTruthy();
    expect(service.submit).not.toHaveBeenCalled();
  });

  it('solo acepta POST', async () => {
    const result = await handleAccessRequest(request({ method: 'GET' }), { service: { submit: vi.fn() } });
    expect(result.status).toBe(405);
    expect(result.headers.Allow).toBe('POST');
  });

  it('rechaza una escritura que viene de otro sitio', async () => {
    const service = { submit: vi.fn() };
    const result = await handleAccessRequest(request({ headers: { host: 'clarity.test', origin: 'https://otro.test' } }), { service });
    expect(result.status).toBe(403);
    expect(service.submit).not.toHaveBeenCalled();
  });

  it('acepta el origen del propio sitio', async () => {
    const service = { submit: vi.fn().mockResolvedValue(undefined) };
    const result = await handleAccessRequest(request({ headers: { host: 'clarity.test', origin: 'https://clarity.test' } }), { service });
    expect(result.status).toBe(201);
  });

  it('un fallo interno responde 500 sin detalles', async () => {
    const service = { submit: vi.fn().mockRejectedValue(new Error('db caída')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await handleAccessRequest(request(), { service });
    spy.mockRestore();
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toContain('db caída');
  });
});
