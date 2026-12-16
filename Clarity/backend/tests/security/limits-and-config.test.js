import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { checkSupabaseKey } from '../../config/supabaseKey.js';
import { requestLogger } from '../../middleware/requestLogger.js';
import { sessionKey } from '../../middleware/rateLimits.js';

const jwt = (role) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`;

describe('clave de Supabase al arrancar', () => {
  it('sin clave de servicio el arranque falla, aunque haya clave pública', () => {
    expect(checkSupabaseKey({ anonKey: 'sb_publishable_x' }).fatal).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(checkSupabaseKey({}).fatal).toMatch(/Falta/);
  });

  it('una clave anon puesta como clave de servicio hace fallar el arranque', () => {
    expect(checkSupabaseKey({ serviceKey: jwt('anon') }).fatal).toMatch(/ANON/);
  });

  it('acepta una clave service_role o una sb_secret_', () => {
    expect(checkSupabaseKey({ serviceKey: jwt('service_role') })).toEqual({ fatal: null, warning: null });
    expect(checkSupabaseKey({ serviceKey: 'sb_secret_abc' })).toEqual({ fatal: null, warning: null });
  });

  it('un rol inesperado solo avisa', () => {
    expect(checkSupabaseKey({ serviceKey: jwt('authenticated') })).toMatchObject({ fatal: null, warning: expect.stringMatching(/authenticated/) });
  });
});

describe('límite por sesión', () => {
  it('dos sesiones distintas desde la misma IP cuentan por separado', () => {
    const a = sessionKey({ headers: { cookie: 'clarity_session=a' }, ip: '1.1.1.1' });
    const b = sessionKey({ headers: { cookie: 'clarity_session=b' }, ip: '1.1.1.1' });
    expect(a).not.toBe(b);
    expect(a).toBe(sessionKey({ headers: { cookie: 'clarity_session=a' }, ip: '2.2.2.2' }));
  });

  it('sin cookie cuenta por IP y no revela la cookie', () => {
    expect(sessionKey({ headers: {}, ip: '1.1.1.1' })).toBe('1.1.1.1');
    expect(sessionKey({ headers: { cookie: 'clarity_session=secreto' }, ip: '1.1.1.1' })).not.toMatch(/secreto/);
  });

  it('añadir cookies que no son de sesión no cambia la clave', () => {
    const base = sessionKey({ headers: { cookie: 'clarity_session=a' }, ip: '1.1.1.1' });
    expect(sessionKey({ headers: { cookie: 'basura=1; clarity_session=a; otra=zzz' }, ip: '1.1.1.1' })).toBe(base);
    expect(sessionKey({ headers: { cookie: 'basura=1' }, ip: '1.1.1.1' })).toBe('1.1.1.1');
  });
});

describe('registro de peticiones', () => {
  it('cada respuesta lleva un X-Request-Id', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('escribe una línea JSON sin la consulta cuando no es entorno de pruebas', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const small = express();
      small.use(requestLogger);
      small.get('/x', (req, res) => res.json({ ok: true }));
      await request(small).get('/x?token=secreto');
      const line = JSON.parse(log.mock.calls[0][0]);
      expect(line).toMatchObject({ method: 'GET', path: '/x', status: 200 });
      expect(JSON.stringify(line)).not.toMatch(/secreto/);
    } finally {
      process.env.NODE_ENV = previous;
      log.mockRestore();
    }
  });
});
