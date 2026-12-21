import { beforeEach, describe, expect, it, vi } from 'vitest';

let failing;

function table(name) {
  let op = 'select';
  const chain = {
    select: () => chain,
    insert: () => { op = 'insert'; return chain; },
    update: () => { op = 'update'; return chain; },
    ilike: () => chain,
    eq: () => chain,
    maybeSingle: async () => {
      if (failing === `select:${name}`) return { data: null, error: new Error('fallo') };
      if (name === 'companies') return { data: { id: 'c1' }, error: null };
      return { data: name === 'users' && failing === 'update:users' ? { id: 'u1', company_id: 'c1' } : null, error: null };
    },
    then: (resolve) => resolve({ data: null, error: failing === `${op}:${name}` ? new Error('fallo') : null }),
  };
  return chain;
}
vi.mock('../../config/supabase.js', () => ({ supabase: { from: table } }));
const { linkLmsUser } = await import('../../services/lmsSyncService.js');

const input = { email: 'p@x.co', fullName: 'P', workosUserId: 'w1', workosOrganizationId: 'org' };

describe('linkLmsUser avisa cuando no pudo vincular a la persona', () => {
  beforeEach(() => { failing = null; vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it.each(['select:users', 'select:companies', 'update:users', 'insert:users'])('lanza si falla %s', async (step) => {
    failing = step;
    await expect(linkLmsUser(input)).rejects.toThrow();
  });

  it('sin fallos termina sin lanzar', async () => {
    await expect(linkLmsUser(input)).resolves.toBeUndefined();
  });
});
