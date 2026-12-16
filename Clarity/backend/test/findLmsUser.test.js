import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLmsUser } from '../services/identityService.js';

const ROW = { id: 'u1', email: 'ana@x.co', workos_user_id: null };

// Base falsa: responde según el filtro usado (por enlace `eq` o por correo `ilike`) y cuenta cuántas consultas se hicieron.
function fakeDb({ byLink = null, byEmail = null } = {}) {
  const queries = [];
  return {
    queries,
    from: () => {
      const query = {
        select: () => query,
        eq: () => { queries.push('enlace'); query.result = { data: byLink }; return query; },
        ilike: () => { queries.push('correo'); query.result = { data: byEmail }; return query; },
        maybeSingle: async () => query.result,
      };
      return query;
    },
  };
}
const auth = (user = {}) => ({ userId: 'wos_1', user: { email: 'ana@x.co', ...user } });

test('el enlace explícito por workos_user_id manda, aunque el correo conste como no verificado', async () => {
  const db = fakeDb({ byLink: { ...ROW, workos_user_id: 'wos_1' } });
  assert.equal((await findLmsUser(auth({ emailVerified: false }), db)).id, 'u1');
  assert.deepEqual(db.queries, ['enlace']);
});

test('un correo que WorkOS marca como NO verificado no enlaza la cuenta por correo (y ni siquiera la busca)', async () => {
  const db = fakeDb({ byEmail: ROW });
  assert.equal(await findLmsUser(auth({ emailVerified: false }), db), null);
  assert.deepEqual(db.queries, ['enlace']);
});

test('un correo verificado, o sin dato (sesiones abiertas antes), sí se enlaza por correo', async () => {
  for (const emailVerified of [true, null, undefined]) {
    const db = fakeDb({ byEmail: ROW });
    assert.equal((await findLmsUser(auth({ emailVerified }), db))?.id, 'u1', `emailVerified=${emailVerified}`);
    assert.deepEqual(db.queries, ['enlace', 'correo']);
  }
});

test('si esa fila ya está enlazada a otra cuenta de WorkOS no se entrega', async () => {
  const db = fakeDb({ byEmail: { ...ROW, workos_user_id: 'wos_otra' } });
  assert.equal(await findLmsUser(auth({ emailVerified: true }), db), null);
});

test('sin correo en la sesión no hay con qué buscar', async () => {
  assert.equal(await findLmsUser({ userId: 'wos_1', user: {} }, fakeDb({ byEmail: ROW })), null);
});
