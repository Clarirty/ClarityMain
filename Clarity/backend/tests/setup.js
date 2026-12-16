import { beforeEach, vi } from 'vitest';
import { resetState } from './helpers/fakes.js';

vi.mock('../config/supabase.js', async () => {
  const { fakeSupabase } = await import('./helpers/fakes.js');
  return { supabase: fakeSupabase };
});

vi.mock('../config/workos.js', async () => {
  const { fakeWorkos, state } = await import('./helpers/fakes.js');
  return {
    getWorkosClient: () => fakeWorkos,
    getClarityOrganizationId: () => 'org_internal',
    getCachedOrganizations: async () => state.organizations,
    invalidateOrganizationsCache: () => {},
    ensureWorkosUser: async () => ({ id: 'user_fake' }),
  };
});

vi.mock('../middleware/session.js', async () => {
  const { state, workosSpies } = await import('./helpers/fakes.js');
  return {
    resolveSession: async () => state.auth,
    getSession: async () => state.session,
    saveWorkosSession: (...args) => workosSpies.saveWorkosSession(...args),
    saveLegacySession: async () => {},
    destroySession: async () => {},
  };
});

vi.mock('../services/identityService.js', async (importOriginal) => {
  const original = await importOriginal();
  const { state } = await import('./helpers/fakes.js');
  return { ...original, resolveLmsIdentity: async () => state.identity };
});

beforeEach(() => {
  resetState();
});
