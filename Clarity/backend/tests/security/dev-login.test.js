import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

const saved = [];
const authenticateWithPassword = vi.fn();
vi.mock('../../config/workos.js', () => ({ getWorkosClient: () => ({ userManagement: { authenticateWithPassword } }) }));
vi.mock('../../middleware/session.js', () => ({ saveWorkosSession: vi.fn(async (req, res, auth) => { saved.push(auth); }) }));

const { devLoginBlockers, isDevLoginEnabled } = await import('../../config/devLogin.js');
const { default: devAuthRoutes } = await import('../../routes/devAuthRoutes.js');

const ok = {
  NODE_ENV: 'development',
  ALLOW_DEV_LOGIN: 'true',
  SUPABASE_URL: 'https://proyecto-dev.supabase.co',
  DEV_SUPABASE_HOST: 'proyecto-dev.supabase.co',
  WORKOS_API_KEY: 'sk_test_abc',
  DEV_LOGIN_PASSWORD: 'x',
};

describe('guardas del login de desarrollo', () => {
  it('con todo en regla queda habilitado', () => {
    expect(devLoginBlockers(ok)).toEqual([]);
    expect(isDevLoginEnabled(ok)).toBe(true);
  });

  it.each([
    ['NODE_ENV production', { NODE_ENV: 'production' }],
    ['NODE_ENV test', { NODE_ENV: 'test' }],
    ['NODE_ENV sin definir', { NODE_ENV: undefined }],
    ['en Vercel', { VERCEL: '1' }],
    ['VERCEL_ENV', { VERCEL_ENV: 'preview' }],
    ['sin ALLOW_DEV_LOGIN', { ALLOW_DEV_LOGIN: undefined }],
    ['ALLOW_DEV_LOGIN distinto de true', { ALLOW_DEV_LOGIN: '1' }],
    ['SUPABASE_URL de otro proyecto (prod)', { SUPABASE_URL: 'https://proyecto-prod.supabase.co' }],
    ['SUPABASE_URL ausente', { SUPABASE_URL: undefined }],
    ['sin DEV_SUPABASE_HOST', { DEV_SUPABASE_HOST: undefined }],
    ['clave de WorkOS en vivo', { WORKOS_API_KEY: 'sk_live_abc' }],
    ['sin contraseña', { DEV_LOGIN_PASSWORD: undefined }],
  ])('queda bloqueado: %s', (_name, override) => {
    const env = { ...ok, ...override };
    expect(isDevLoginEnabled(env)).toBe(false);
    expect(devLoginBlockers(env).length).toBeGreaterThan(0);
  });

  it('en el entorno de pruebas de la suite está apagado', () => {
    expect(isDevLoginEnabled(process.env)).toBe(false);
  });
});

describe('POST /dev-login', () => {
  const app = () => { const a = express(); a.use(express.json()); a.use('/api/auth', devAuthRoutes); return a; };

  it('rechaza correos que no son de un usuario QA sin llamar a WorkOS', async () => {
    process.env.DEV_LOGIN_PASSWORD = 'x';
    for (const email of ['persona@empresa.com', 'admin@gmail.com', 'x@clarity-dev.test.evil.com', 'otro']) {
      const res = await request(app()).post('/api/auth/dev-login').send({ email });
      expect(res.status).toBe(400);
    }
    expect(authenticateWithPassword).not.toHaveBeenCalled();
  });

  it('un usuario QA entra con una sesión real de WorkOS', async () => {
    process.env.DEV_LOGIN_PASSWORD = 'x';
    authenticateWithPassword.mockResolvedValueOnce({ user: { id: 'u1', email: 'qa.admin.alfa@clarity-dev.test' }, accessToken: 't', refreshToken: 'r' });
    const res = await request(app()).post('/api/auth/dev-login').send({ email: 'QA.Admin.Alfa@clarity-dev.test' });
    expect(res.status).toBe(200);
    expect(authenticateWithPassword).toHaveBeenCalledWith(expect.objectContaining({ email: 'qa.admin.alfa@clarity-dev.test' }));
    expect(saved).toHaveLength(1);
  });

  it('si WorkOS rechaza, responde 401 y no guarda sesión', async () => {
    saved.length = 0;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    authenticateWithPassword.mockRejectedValueOnce(Object.assign(new Error('no'), { code: 'invalid_credentials' }));
    const res = await request(app()).post('/api/auth/dev-login').send({ email: 'qa.admin.alfa@clarity-dev.test' });
    expect(res.status).toBe(401);
    expect(saved).toHaveLength(0);
  });
});

describe('la app real', () => {
  it('no expone /api/auth/dev-login cuando las guardas no se cumplen', async () => {
    const { default: realApp } = await import('../../app.js');
    const res = await request(realApp).post('/api/auth/dev-login').send({ email: 'qa.admin.alfa@clarity-dev.test' });
    expect(res.status).toBe(404);
  });
});
