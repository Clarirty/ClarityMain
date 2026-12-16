import { describe, expect, it } from 'vitest';
import { loggablePath } from '../../middleware/requestLogger.js';
import { revokeInvitation } from '../../services/invitationService.js';
import { queriesOn, hasFilter, state } from '../helpers/fakes.js';

describe('el token de una invitación no se escribe en los logs', () => {
  it('enmascara el token de /accept-invite y quita la consulta', () => {
    expect(loggablePath('/api/auth/accept-invite/abc123SECRET?x=1')).toBe('/api/auth/accept-invite/:token');
    expect(loggablePath('/api/auth/accept-invite/abc123SECRET')).toBe('/api/auth/accept-invite/:token');
  });

  it('no toca el resto de las rutas', () => {
    expect(loggablePath('/api/courses/123?page=2')).toBe('/api/courses/123');
    expect(loggablePath('/api/auth/login')).toBe('/api/auth/login');
  });
});

describe('revocar una invitación', () => {
  it('solo cambia invitaciones pendientes: una ya aceptada no pasa a revocada', async () => {
    state.queries.length = 0;
    await revokeInvitation('inv_1', 'org_client');
    const [query] = queriesOn('user_invitations', 'update');
    expect(hasFilter(query, 'status', 'pending')).toBe(true);
  });
});
