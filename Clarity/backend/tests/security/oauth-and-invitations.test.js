import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sideEffects = vi.hoisted(() => ({ linkLmsUser: vi.fn(async () => undefined), setCompanyStatus: vi.fn(async () => ({ ok: true })) }));

vi.mock('../../services/accountConflictService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  findEmailConflict: async () => null,
}));
vi.mock('../../services/lmsSyncService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  linkLmsUser: (...args) => sideEffects.linkLmsUser(...args),
}));
vi.mock('../../services/companyAdminService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  setCompanyStatus: (...args) => sideEffects.setCompanyStatus(...args),
}));

const { default: app } = await import('../../app.js');
const { authAs, hasFilter, hasOp, queriesOn, state, workosSpies } = await import('../helpers/fakes.js');

const TOKEN = 'abcDEF123456_-abcDEF123456_-abcDEF123456';
const stateOf = (location) => new URL(location).searchParams.get('state');

const pendingInvitation = (overrides = {}) => ({
  id: 'inv_1',
  token: TOKEN,
  email: 'ana@client.test',
  name: 'Ana Pérez',
  status: 'pending',
  expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  workos_organization_id: 'org_client',
  role_slug: 'member',
  ...overrides,
});

// Devuelve `claim` para la escritura que acepta la invitación y `row` para las lecturas.
const invitationsTable = (row, claim = { data: { id: 'inv_1' }, error: null }) => (record) => {
  if (hasOp(record, 'update')) return claim;
  return { data: row, error: null };
};

beforeEach(() => {
  sideEffects.linkLmsUser.mockClear();
  sideEffects.setCompanyStatus.mockClear();
  state.organizations = [{ id: 'org_client', name: 'Cliente' }];
});

describe('H-16 inicio de sesión con nonce y returnTo validado', () => {
  it('guarda un nonce en la sesión y lo manda dentro del state junto al returnTo', async () => {
    const res = await request(app).get('/api/auth/login').query({ returnTo: '/developer/usuarios' });
    expect(res.status).toBe(302);
    const stateParam = stateOf(res.headers.location);
    expect(stateParam).toBe(`${state.session.oauthNonce}./developer/usuarios`);
    expect(state.session.oauthNonce.length).toBeGreaterThanOrEqual(24);
  });

  it('cada inicio de sesión genera un nonce distinto', async () => {
    await request(app).get('/api/auth/login');
    const first = state.session.oauthNonce;
    await request(app).get('/api/auth/login');
    expect(state.session.oauthNonce).not.toBe(first);
  });

  it.each(['//evil.test', 'https://evil.test/x', '/\\evil.test', 'javascript:alert(1)', `/${'a'.repeat(300)}`])(
    'descarta un returnTo peligroso: %s',
    async (returnTo) => {
      const res = await request(app).get('/api/auth/login').query({ returnTo });
      expect(stateOf(res.headers.location)).toBe(`${state.session.oauthNonce}.`);
    }
  );
});

describe('H-16 retorno de Google (callback)', () => {
  const start = async (returnTo) => {
    const res = await request(app).get('/api/auth/login').query(returnTo ? { returnTo } : {});
    return stateOf(res.headers.location);
  };

  it('con el nonce correcto abre la sesión y respeta el returnTo', async () => {
    const stateParam = await start('/developer/usuarios');
    const res = await request(app).get('/api/auth/callback').query({ code: 'c1', state: stateParam });
    expect(workosSpies.saveWorkosSession).toHaveBeenCalledTimes(1);
    const location = new URL(res.headers.location);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('sso')).toBe('ok');
    expect(location.searchParams.get('returnTo')).toBe('/developer/usuarios');
  });

  it('sin state o con un nonce ajeno rechaza antes de pedir nada a Google', async () => {
    await start();
    const forged = await request(app).get('/api/auth/callback').query({ code: 'c1', state: 'nonce-falso./developer' });
    const missing = await request(app).get('/api/auth/callback').query({ code: 'c1' });
    for (const res of [forged, missing]) {
      expect(new URL(res.headers.location).searchParams.get('error')).toBe('oauth_failed');
    }
    expect(workosSpies.authenticateWithCode).not.toHaveBeenCalled();
    expect(workosSpies.saveWorkosSession).not.toHaveBeenCalled();
  });

  it('un state ya usado no sirve otra vez (repetición)', async () => {
    const stateParam = await start();
    await request(app).get('/api/auth/callback').query({ code: 'c1', state: stateParam });
    workosSpies.authenticateWithCode.mockClear();
    workosSpies.saveWorkosSession.mockClear();
    const replay = await request(app).get('/api/auth/callback').query({ code: 'c2', state: stateParam });
    expect(new URL(replay.headers.location).searchParams.get('error')).toBe('oauth_failed');
    expect(workosSpies.authenticateWithCode).not.toHaveBeenCalled();
  });

  it('ignora un returnTo malicioso aunque el nonce sea válido', async () => {
    await start();
    const stateParam = `${state.session.oauthNonce}.//evil.test`;
    const res = await request(app).get('/api/auth/callback').query({ code: 'c1', state: stateParam });
    const location = new URL(res.headers.location);
    expect(location.host).toBe('localhost:5173');
    expect(location.searchParams.get('returnTo')).toBeNull();
  });

  it('un token de invitación con caracteres raros no se copia a la URL de regreso', async () => {
    await start();
    const evil = 'x&error=none#frag';
    const res = await request(app).get('/api/auth/callback').query({ error: 'access_denied', state: `${state.session.oauthNonce}.${evil}` });
    const location = new URL(res.headers.location);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('token')).toBeNull();
  });
});

describe('H-16 consulta pública de una invitación', () => {
  it('un token con forma inválida responde not_found sin consultar la base', async () => {
    const res = await request(app).get('/api/auth/accept-invite/corto');
    expect(res.body).toEqual({ status: 'not_found' });
    expect(queriesOn('user_invitations', 'select')).toHaveLength(0);
  });

  it('una invitación pendiente devuelve el enlace de Google con nonce y token', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    const res = await request(app).get(`/api/auth/accept-invite/${TOKEN}`);
    expect(res.body.status).toBe('pending');
    const stateParam = stateOf(res.body.authorizationUrl);
    expect(stateParam).toBe(`${state.session.oauthNonce}.${TOKEN}`);
    expect(res.body.companyName).toBe('Cliente');
  });

  it.each(['accepted', 'revoked'])('una invitación %s no ofrece enlace', async (status) => {
    state.tables.user_invitations = invitationsTable(pendingInvitation({ status }));
    const res = await request(app).get(`/api/auth/accept-invite/${TOKEN}`);
    expect(res.body).toEqual({ status });
  });
});

describe('H-15 aceptar una invitación es atómico', () => {
  const accept = async () => {
    const res = await request(app).get(`/api/auth/accept-invite/${TOKEN}`);
    const stateParam = stateOf(res.body.authorizationUrl);
    return request(app).get('/api/auth/callback').query({ code: 'c1', state: stateParam });
  };

  it('reclama la invitación con una escritura condicionada a que siga pendiente', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    const res = await accept();
    expect(new URL(res.headers.location).pathname).toBe('/accept-invite/success');
    const claim = queriesOn('user_invitations', 'update')[0];
    expect(hasFilter(claim, 'id', 'inv_1')).toBe(true);
    expect(hasFilter(claim, 'status', 'pending')).toBe(true);
    expect(workosSpies.createMembership).toHaveBeenCalledTimes(1);
    expect(sideEffects.linkLmsUser).toHaveBeenCalledTimes(1);
  });

  it('si otra petición la aceptó primero, no repite la membresía ni el alta', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    const first = await request(app).get(`/api/auth/accept-invite/${TOKEN}`);
    // La invitación se ve pendiente hasta que se intenta reclamar: ahí otra
    // petición ya la había aceptado (la escritura condicionada no toca filas).
    const claimAttempted = () => state.queries.some((query) => query.table === 'user_invitations' && hasOp(query, 'update'));
    state.tables.user_invitations = (record) =>
      hasOp(record, 'update')
        ? { data: null, error: null }
        : { data: pendingInvitation({ status: claimAttempted() ? 'accepted' : 'pending' }), error: null };
    const res = await request(app)
      .get('/api/auth/callback')
      .query({ code: 'c1', state: stateOf(first.body.authorizationUrl) });
    expect(new URL(res.headers.location).pathname).toBe('/accept-invite/success');
    expect(workosSpies.createMembership).not.toHaveBeenCalled();
    expect(sideEffects.linkLmsUser).not.toHaveBeenCalled();
  });

  it('si la revocaron mientras tanto, no crea la membresía', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    const first = await request(app).get(`/api/auth/accept-invite/${TOKEN}`);
    state.tables.user_invitations = (record) =>
      hasOp(record, 'update') ? { data: null, error: null } : { data: pendingInvitation({ status: 'revoked' }), error: null };
    const res = await request(app)
      .get('/api/auth/callback')
      .query({ code: 'c1', state: stateOf(first.body.authorizationUrl) });
    expect(new URL(res.headers.location).pathname).toBe('/accept-invite');
    expect(workosSpies.createMembership).not.toHaveBeenCalled();
  });

  it('si falla la membresía, la invitación vuelve a quedar pendiente para reintentar', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    workosSpies.createMembership.mockRejectedValueOnce(new Error('WorkOS caído'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await accept();
    expect(new URL(res.headers.location).searchParams.get('error')).toBe('membership_failed');
    const writes = queriesOn('user_invitations', 'update').map((query) => query.ops.find(([name]) => name === 'update')[1][0]);
    expect(writes.map((write) => write.status)).toEqual(['accepted', 'pending']);
    expect(sideEffects.linkLmsUser).not.toHaveBeenCalled();
  });

  it('si no se puede crear la fila del LMS, la invitación vuelve a quedar pendiente para reintentar', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    sideEffects.linkLmsUser.mockRejectedValueOnce(new Error('Supabase caído'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await accept();
    expect(new URL(res.headers.location).searchParams.get('error')).toBe('membership_failed');
    const writes = queriesOn('user_invitations', 'update').map((query) => query.ops.find(([name]) => name === 'update')[1][0]);
    expect(writes.map((write) => write.status)).toEqual(['accepted', 'pending']);
  });

  it('un correo distinto al invitado no consume la invitación', async () => {
    state.tables.user_invitations = invitationsTable(pendingInvitation());
    state.authResponse = { user: { id: 'u_other', email: 'otra@client.test' } };
    const res = await accept();
    expect(new URL(res.headers.location).searchParams.get('error')).toBe('email_mismatch');
    expect(queriesOn('user_invitations', 'update')).toHaveLength(0);
    expect(workosSpies.createMembership).not.toHaveBeenCalled();
  });
});

describe('H-16 cierre de sesión', () => {
  it('revoca la sesión en WorkOS además de borrar la cookie', async () => {
    authAs.employee();
    state.auth = { ...state.auth, sessionId: 'sess_1' };
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(workosSpies.revokeSession).toHaveBeenCalledWith({ sessionId: 'sess_1' });
  });

  it('una cuenta suspendida o de empresa inactiva también puede cerrar sesión', async () => {
    authAs.employee();
    state.identity = { ...state.identity, accountStatus: 'suspended' };
    state.auth = { ...state.auth, sessionId: 'sess_2' };
    expect((await request(app).get('/api/tickets')).status).toBe(403);
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(workosSpies.revokeSession).toHaveBeenCalledWith({ sessionId: 'sess_2' });
  });

  it('sin sesión el cierre no falla: solo deja la cookie limpia', async () => {
    state.auth = null;
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
  });

  it('si WorkOS falla al revocar, igual cierra la sesión local', async () => {
    authAs.employee();
    state.auth = { ...state.auth, sessionId: 'sess_1' };
    workosSpies.revokeSession.mockRejectedValueOnce(new Error('sin red'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
  });
});
