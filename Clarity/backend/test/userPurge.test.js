import { test } from 'node:test';
import assert from 'node:assert/strict';
import { purgeUserData } from '../services/userPurgeService.js';

/** Cliente falso que registra cada delete() con sus filtros. `failOn` hace que esa tabla devuelva error. */
function fakeDb(failOn = {}, ticketPaths = []) {
  const calls = [];
  const removedPaths = [];
  return {
    calls, removedPaths,
    storage: { from: () => ({ remove: async paths => { removedPaths.push(...paths); return { error: null }; } }) },
    from(table) {
      return {
        select() {
          const query = {
            eq() { return query; },
            range() { return Promise.resolve({ data: ticketPaths.map(attachment_path => ({ attachment_path })), error: null }); },
          };
          return query;
        },
        delete() {
          const op = { table, filters: [] };
          calls.push(op);
          const query = {
            eq(column, value) { op.filters.push(['eq', column, value]); return query; },
            ilike(column, value) { op.filters.push(['ilike', column, value]); return query; },
            then(resolve) { resolve({ error: failOn[table] ? { message: failOn[table] } : null }); },
          };
          return query;
        },
      };
    },
  };
}

const person = { lmsUserId: 'lms-1', email: 'Ana.Perez@Empresa.com ' };

test('borra la fila del usuario, su registro en la nómina y sus invitaciones', async () => {
  const db = fakeDb();
  await purgeUserData(db, person);
  const byTable = Object.fromEntries(db.calls.map(call => [call.table, call.filters]));
  assert.deepEqual(Object.keys(byTable).sort(), ['company_roster', 'user_invitations', 'users']);
  assert.deepEqual(byTable.users, [['eq', 'id', 'lms-1']]);
  assert.deepEqual(byTable.company_roster, [['eq', 'email', 'ana.perez@empresa.com']]);
  assert.deepEqual(byTable.user_invitations, [['ilike', 'email', 'ana.perez@empresa.com']]);
});

test('las invitaciones se buscan sin tratar _ o % como comodines', async () => {
  const db = fakeDb();
  await purgeUserData(db, { ...person, email: 'a_b%c@x.com' });
  assert.equal(db.calls.find(call => call.table === 'user_invitations').filters[0][2], 'a\\_b\\%c@x.com');
});

test('sin fila de usuario igual limpia lo que se guarda por correo', async () => {
  const db = fakeDb();
  await purgeUserData(db, { lmsUserId: null, email: 'a@x.com' });
  assert.deepEqual(db.calls.map(call => call.table).sort(), ['company_roster', 'user_invitations']);
});

test('sin correo solo borra la fila del usuario', async () => {
  const db = fakeDb();
  await purgeUserData(db, { lmsUserId: 'lms-1', email: null });
  assert.deepEqual(db.calls.map(call => call.table), ['users']);
});

test('si falla el borrado del usuario lanza el error y no toca nada más', async () => {
  const db = fakeDb({ users: 'violates foreign key' });
  await assert.rejects(purgeUserData(db, person), /violates foreign key/);
  assert.deepEqual(db.calls.map(call => call.table), ['users']);
});

test('si falla la nómina lanza el error con la tabla', async () => {
  await assert.rejects(purgeUserData(fakeDb({ company_roster: 'permiso denegado' }), person), /company_roster.*permiso denegado/);
});

test('al borrar la persona limpia sus capturas privadas después de borrar los tickets', async () => {
  const db = fakeDb({}, ['tickets/a.png', 'tickets/b.jpg']);
  await purgeUserData(db, person);
  assert.deepEqual(db.removedPaths, ['tickets/a.png', 'tickets/b.jpg']);
});
