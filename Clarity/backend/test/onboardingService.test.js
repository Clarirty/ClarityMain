import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmOnboardingCargo, saveOnboardingName } from '../services/onboardingService.js';

const identity = { id: 'u1', email: 'ana@x.co', companyOrganizationId: 'org1' };

// Las pruebas no deben lanzar la asignación real del examen: se le pasa un doble salvo que la prueba quiera mirarla.
const confirm = (who, input, deps) => confirmOnboardingCargo(who, input, { onCargoConfirmed: () => {}, ...deps });

function fakeUsersDb({ error = null } = {}) {
  const updates = [];
  return {
    updates,
    from: () => ({ update: values => ({ eq: async (column, value) => { updates.push({ values, column, value }); return { error }; } }) }),
  };
}
const fakeWorkos = ({ fail = false } = {}) => {
  const calls = [];
  return { calls, get: () => ({ userManagement: { updateUser: async args => { calls.push(args); if (fail) throw new Error('WorkOS caído'); } } }) };
};

test('confirmar el nombre guarda nombre completo, marca el onboarding y avisa a WorkOS', async () => {
  const db = fakeUsersDb();
  const workos = fakeWorkos();
  await saveOnboardingName(identity, { kind: 'workos', userId: 'wos_1' }, { firstName: '  Ana ', lastName: ' Pérez Gómez ' }, { db, workos: workos.get });
  assert.deepEqual(db.updates, [{ values: { full_name: 'Ana Pérez Gómez', onboarding_completed: true }, column: 'id', value: 'u1' }]);
  assert.deepEqual(workos.calls, [{ userId: 'wos_1', firstName: 'Ana', lastName: 'Pérez Gómez' }]);
});

test('sin apellido se guarda solo el nombre y WorkOS recibe el apellido vacío como no definido', async () => {
  const db = fakeUsersDb();
  const workos = fakeWorkos();
  await saveOnboardingName(identity, { kind: 'workos', userId: 'wos_1' }, { firstName: 'Ana' }, { db, workos: workos.get });
  assert.equal(db.updates[0].values.full_name, 'Ana');
  assert.equal(workos.calls[0].lastName, undefined);
});

test('si WorkOS falla el nombre igual queda guardado; si la base falla el error sube', async () => {
  const silent = console.error;
  console.error = () => {};
  try {
    const db = fakeUsersDb();
    await saveOnboardingName(identity, { kind: 'workos', userId: 'wos_1' }, { firstName: 'Ana' }, { db, workos: fakeWorkos({ fail: true }).get });
    assert.equal(db.updates.length, 1);
    await assert.rejects(saveOnboardingName(identity, { kind: 'workos', userId: 'w' }, { firstName: 'Ana' }, { db: fakeUsersDb({ error: new Error('x') }), workos: fakeWorkos().get }), { status: 500 });
  } finally { console.error = silent; }
});

test('el nombre es obligatorio y la cuenta debe tener perfil; una sesión que no es de WorkOS no llama a WorkOS', async () => {
  const workos = fakeWorkos();
  await assert.rejects(saveOnboardingName(identity, {}, { firstName: '   ' }, { db: fakeUsersDb(), workos: workos.get }), { status: 400, message: 'El nombre es requerido.' });
  await assert.rejects(saveOnboardingName(null, {}, { firstName: 'Ana' }, { db: fakeUsersDb(), workos: workos.get }), { status: 400 });
  await saveOnboardingName(identity, { kind: 'legacy' }, { firstName: 'Ana' }, { db: fakeUsersDb(), workos: workos.get });
  assert.equal(workos.calls.length, 0);
});

// Catálogo de la empresa: ids p0, p1, p2...
const CATALOG = ['Analista', 'Gerente', 'Análisis de datos', 'Auxiliar de Bodega', 'Contador'];
const catalog = async () => CATALOG.map((name, index) => ({ id: `p${index}`, name }));
const person = { ...identity, company_id: 'c1' };

/** Base falsa: la nómina responde el cargo registrado (id del catálogo o null) y `users` guarda lo que se actualiza. */
function fakeDb({ registered = null, error = null } = {}) {
  const updates = [];
  return {
    updates,
    from(table) {
      if (table === 'company_roster') {
        const row = registered ? { position_id: registered, position: { name: CATALOG[Number(registered.slice(1))] } } : null;
        const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
        return query;
      }
      return { update: values => ({ eq: async (column, value) => { updates.push({ values, column, value }); return { error }; } }) };
    },
  };
}

const confirmed = (id) => ({ position_id: id, selected_position_id: id, position_status: 'confirmed' });

test('el cargo que coincide con el registrado queda confirmado, sin importar mayúsculas', async () => {
  const db = fakeDb({ registered: 'p0' });
  const result = await confirm(person, { cargo: ' analista ' }, { db, positions: catalog });
  assert.deepEqual(result, { success: true, cargoStatus: 'confirmed', registeredCargo: 'Analista' });
  assert.deepEqual(db.updates[0], { values: confirmed('p0'), column: 'id', value: 'u1' });
});

test('el cargo se busca en el catálogo sin importar tildes ni espacios de más', async () => {
  const db = fakeDb({ registered: 'p2' });
  assert.equal((await confirm(person, { cargo: 'Analisis   de datos' }, { db, positions: catalog })).cargoStatus, 'confirmed');
  assert.deepEqual(db.updates[0].values, confirmed('p2'));
});

test('un cargo distinto del registrado queda en conflicto y conserva el de la empresa', async () => {
  const db = fakeDb({ registered: 'p0' });
  const result = await confirm(person, { cargo: 'Gerente' }, { db, positions: catalog });
  assert.equal(result.cargoStatus, 'mismatch');
  assert.deepEqual(db.updates[0].values, { position_id: 'p0', selected_position_id: 'p1', position_status: 'mismatch' });
});

test('sin cargo registrado se confía en la persona, y los datos faltantes se rechazan', async () => {
  const db = fakeDb();
  assert.equal((await confirm(person, { cargo: 'Gerente' }, { db, positions: catalog })).cargoStatus, 'confirmed');
  assert.deepEqual(db.updates[0].values, confirmed('p1'));
  await assert.rejects(confirm(person, { cargo: '' }, { db, positions: catalog }), { status: 400, message: 'El cargo es requerido.' });
  await assert.rejects(confirm(person, { cargo: 42 }, { db, positions: catalog }), { status: 400 });
  await assert.rejects(confirm({ id: 'u1' }, { cargo: 'Gerente' }, { db, positions: catalog }), { status: 400 });
});

test('un cargo que no está en el catálogo se rechaza y no se guarda nada', async () => {
  const db = fakeDb({ registered: 'p4' });
  await assert.rejects(confirm(person, { cargo: 'Presidente de la galaxia' }, { db, positions: catalog }), { status: 400, message: 'Elige un cargo de la lista de tu empresa.' });
  assert.equal(db.updates.length, 0);
});

test('un cargo de más de 120 caracteres se rechaza antes de consultar nada', async () => {
  let consulted = false;
  const positions = async () => { consulted = true; return []; };
  await assert.rejects(confirm(person, { cargo: 'x'.repeat(121) }, { db: fakeDb(), positions }), { status: 400, message: /120 caracteres/ });
  assert.equal(consulted, false);
});

test('una cuenta sin empresa no tiene cargo que confirmar y no consulta el catálogo', async () => {
  let consulted = false;
  const positions = async () => { consulted = true; return []; };
  await assert.rejects(confirm(identity, { cargo: 'Gerente' }, { db: fakeDb(), positions }), { status: 400 });
  assert.equal(consulted, false);
});

test('al confirmar el cargo se dispara la entrega del examen con el id de la persona; ante un conflicto o un fallo, no', async () => {
  const delivered = [];
  const onCargoConfirmed = (userId) => delivered.push(userId);

  await confirmOnboardingCargo(person, { cargo: 'Analista' }, { db: fakeDb({ registered: 'p0' }), positions: catalog, onCargoConfirmed });
  assert.deepEqual(delivered, ['u1']);

  await confirmOnboardingCargo(person, { cargo: 'Gerente' }, { db: fakeDb(), positions: catalog, onCargoConfirmed });
  assert.deepEqual(delivered, ['u1', 'u1'], 'la empresa no tenía cargo registrado: queda confirmado');

  await confirmOnboardingCargo(person, { cargo: 'Gerente' }, { db: fakeDb({ registered: 'p0' }), positions: catalog, onCargoConfirmed });
  assert.equal(delivered.length, 2, 'en conflicto (mismatch) todavía no se entrega nada');

  const silent = console.error;
  console.error = () => {};
  try {
    await assert.rejects(confirmOnboardingCargo(person, { cargo: 'Analista' }, { db: fakeDb({ registered: 'p0', error: new Error('x') }), positions: catalog, onCargoConfirmed }), { status: 500 });
  } finally { console.error = silent; }
  assert.equal(delivered.length, 2);
});

test('el nombre y el apellido tienen tope: no llega un 500 de la base ni un valor sin acotar a WorkOS', async () => {
  const workos = fakeWorkos();
  await assert.rejects(saveOnboardingName({ id: 'u1' }, { kind: 'workos', userId: 'w1' }, { firstName: 'a'.repeat(101) }, { db: fakeUsersDb(), workos: workos.get }), { status: 400 });
  await assert.rejects(saveOnboardingName({ id: 'u1' }, { kind: 'workos', userId: 'w1' }, { firstName: 'Ana', lastName: 'b'.repeat(101) }, { db: fakeUsersDb(), workos: workos.get }), { status: 400 });
  assert.equal(workos.calls.length, 0);
});

test('con el onboarding terminado y el cargo confirmado no se puede cambiar el cargo desde aquí', async () => {
  const done = { ...identity, company_id: 'c1', onboardingCompleted: true, cargoStatus: 'confirmed' };
  await assert.rejects(confirm(done, { cargo: 'Analista' }, { db: fakeUsersDb(), positions: async () => [{ id: 'p1', name: 'Analista' }] }), { status: 409 });
});

test('una persona de empresa sin cargo no puede dar por terminado el onboarding', async () => {
  const db = fakeUsersDb();
  const who = { ...identity, role: 'Usuario', company_id: 'c1', cargo: null };
  await assert.rejects(
    saveOnboardingName(who, { kind: 'workos', userId: 'w' }, { firstName: 'Ana' }, { db, workos: fakeWorkos().get, positions: async () => [{ id: 'p1', name: 'Analista' }] }),
    { status: 400 },
  );
  assert.equal(db.updates.length, 0);
});

test('con cargo, sin catálogo o siendo el responsable de la empresa, el nombre sí cierra el onboarding', async () => {
  const withCatalog = async () => [{ id: 'p1', name: 'Analista' }];
  for (const [who, positions] of [
    [{ ...identity, role: 'Usuario', company_id: 'c1', cargo: 'Analista' }, withCatalog],
    [{ ...identity, role: 'Usuario', company_id: 'c1', cargo: null }, async () => []],
    [{ ...identity, role: 'Admin', company_id: 'c1', cargo: null }, withCatalog],
  ]) {
    const db = fakeUsersDb();
    await saveOnboardingName(who, { kind: 'workos', userId: 'w' }, { firstName: 'Ana' }, { db, workos: fakeWorkos().get, positions });
    assert.equal(db.updates.length, 1);
  }
});
