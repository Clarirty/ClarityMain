import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listAllWorkos } from '../utils/workosPages.js';

// Un listado de WorkOS falso: `total` elementos, devueltos de `limit` en `limit` con el cursor `after`.
function fakeList(total) {
  const calls = [];
  const items = Array.from({ length: total }, (_, index) => ({ id: `item_${String(index).padStart(4, '0')}` }));
  const fetchPage = async ({ limit, after }) => {
    calls.push({ limit, after });
    const start = after ? items.findIndex(item => item.id === after) + 1 : 0;
    const data = items.slice(start, start + limit);
    return { data, listMetadata: { after: start + limit < total ? data.at(-1).id : null } };
  };
  return { calls, fetchPage, items };
}

test('trae todas las páginas, no solo las primeras 100', async () => {
  const { calls, fetchPage, items } = fakeList(250);
  const result = await listAllWorkos(fetchPage);
  assert.equal(result.data.length, 250);
  assert.deepEqual(result.data, items);
  assert.deepEqual(calls.map(call => call.limit), [100, 100, 100]);
  assert.deepEqual(calls.map(call => call.after), [undefined, 'item_0099', 'item_0199']);
});

test('una lista corta se pide una sola vez, y una vacía devuelve data vacío', async () => {
  const short = fakeList(40);
  assert.equal((await listAllWorkos(short.fetchPage)).data.length, 40);
  assert.equal(short.calls.length, 1);
  assert.deepEqual((await listAllWorkos(fakeList(0).fetchPage)).data, []);
});

test('un listado exacto de 100 no pide una página de más si WorkOS dice que no hay siguiente', async () => {
  const { calls, fetchPage } = fakeList(100);
  assert.equal((await listAllWorkos(fetchPage)).data.length, 100);
  assert.equal(calls.length, 1);
});

test('respuestas sin listMetadata (como en las pruebas) cuentan como una sola página', async () => {
  const result = await listAllWorkos(async () => ({ data: [{ id: 'a' }, { id: 'b' }] }));
  assert.deepEqual(result.data, [{ id: 'a' }, { id: 'b' }]);
});

test('un cursor que no avanza no deja el ciclo infinito: se detiene en el tope de páginas', async () => {
  let calls = 0;
  const result = await listAllWorkos(async () => { calls += 1; return { data: [{ id: 'x' }], listMetadata: { after: 'siempre' } }; }, { maxPages: 5 });
  assert.equal(calls, 5);
  assert.equal(result.data.length, 5);
});

test('un fallo de WorkOS en cualquier página sube y no devuelve una lista incompleta', async () => {
  let page = 0;
  await assert.rejects(listAllWorkos(async () => {
    page += 1;
    if (page === 2) throw new Error('WorkOS caído');
    return { data: [{ id: `p${page}` }], listMetadata: { after: `p${page}` } };
  }), /WorkOS caído/);
});

test('pasa el tamaño de página que se le pide', async () => {
  const { calls, fetchPage } = fakeList(30);
  await listAllWorkos(fetchPage, { pageSize: 10 });
  assert.deepEqual(calls.map(call => call.limit), [10, 10, 10]);
});
