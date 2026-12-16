import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createCompanyPosition, listCompanyPositions, uploadCompanyPositions } from '../services/positionService.js';

// Organizaciones de WorkOS y su empresa (companies.id).
const COMPANY_BY_ORG = { org1: 'co1', otra: 'co2' };

/** Base falsa de `companies` y `company_positions`: guarda lo insertado y responde como supabase-js. */
function fakeDb(initial = []) {
  const rows = initial.map(({ org = 'org1', ...row }, index) => ({ id: `p${index}`, company_id: COMPANY_BY_ORG[org], ...row }));
  const inserted = [];
  return {
    rows,
    inserted,
    from: (table) => {
      if (table === 'companies') {
        let org = null;
        const lookup = { select: () => lookup, eq: (_column, value) => { org = value; return lookup; }, maybeSingle: async () => ({ data: COMPANY_BY_ORG[org] ? { id: COMPANY_BY_ORG[org] } : null, error: null }) };
        return lookup;
      }
      let filtered = rows;
      const query = {
        select: () => query,
        eq: (column, value) => {
          const companyId = column === 'companies.workos_organization_id' ? COMPANY_BY_ORG[value] : null;
          filtered = filtered.filter((row) => (companyId ? row.company_id === companyId : row[column] === value));
          return query;
        },
        order: () => query,
        insert: (payload) => {
          const list = Array.isArray(payload) ? payload : [payload];
          inserted.push(...list);
          list.forEach((item, index) => rows.push({ id: `n${rows.length + index}`, ...item }));
          const result = { data: list[0] ? { id: 'new', name: list[0].name } : null, error: null };
          return Object.assign(Promise.resolve(result), { select: () => ({ single: async () => result }) });
        },
        then: (resolve) => resolve({ data: filtered.map(({ id, name }) => ({ id, name })), error: null }),
      };
      return query;
    },
  };
}

async function workbookBuffer(names) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Cargos');
  names.forEach((name) => sheet.addRow([name]));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('crear un cargo guarda el nombre limpio, sin espacios de más', async () => {
  const db = fakeDb();
  const result = await createCompanyPosition('org1', '  Auxiliar   de bodega ', { db });
  assert.equal(result.ok, true);
  assert.deepEqual(db.inserted, [{ company_id: 'co1', name: 'Auxiliar de bodega' }]);
});

test('no deja crear el mismo cargo escrito distinto (mayúsculas, tildes, espacios)', async () => {
  const db = fakeDb([{ name: 'Análisis de datos' }]);
  for (const variant of ['analisis de datos', 'ANÁLISIS  DE DATOS', ' Analisis de Datos ']) {
    const result = await createCompanyPosition('org1', variant, { db });
    assert.deepEqual(result, { ok: false, error: 'Ese cargo ya está en la lista de esta empresa.' }, variant);
  }
  assert.equal(db.inserted.length, 0);
});

test('un cargo distinto sí se crea, y el catálogo de otra empresa no cuenta', async () => {
  const db = fakeDb([{ name: 'Contador', org: 'otra' }]);
  const result = await createCompanyPosition('org1', 'Contador', { db });
  assert.equal(result.ok, true);
  assert.equal(db.inserted.length, 1);
});

test('si la base ya rechaza el duplicado (índice único) se responde igual de claro', async () => {
  const db = {
    from: () => {
      const query = { select: () => query, eq: () => query, order: () => query, then: (resolve) => resolve({ data: [], error: null }),
        maybeSingle: async () => ({ data: { id: 'co1' }, error: null }),
        insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '23505' } }) }) }) };
      return query;
    },
  };
  assert.deepEqual(await createCompanyPosition('org1', 'Contador', { db }), { ok: false, error: 'Ese cargo ya está en la lista de esta empresa.' });
});

test('el listado devuelve solo los cargos de la empresa', async () => {
  const db = fakeDb([{ name: 'Contador' }, { name: 'Jefe', org: 'otra' }]);
  assert.deepEqual((await listCompanyPositions('org1', { db })).map((p) => p.name), ['Contador']);
});

test('la carga masiva junta variantes del mismo cargo y salta los que ya existen', async () => {
  const db = fakeDb([{ name: 'Contador' }]);
  const buffer = await workbookBuffer(['Cargo', 'Auxiliar de Bodega', 'auxiliar  de bodega', 'Análista', 'Analista', 'CONTADOR', 'Vendedor']);
  const result = await uploadCompanyPositions('org1', buffer, { db });
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { created: 3, skipped: 1 });
  assert.deepEqual(db.inserted.map((row) => row.name).sort(), ['Análista', 'Auxiliar de Bodega', 'Vendedor']);
});

test('la carga masiva rechaza archivos vacíos y nombres demasiado largos', async () => {
  const db = fakeDb();
  assert.equal((await uploadCompanyPositions('org1', await workbookBuffer(['Cargo']), { db })).ok, false);
  const tooLong = await uploadCompanyPositions('org1', await workbookBuffer(['x'.repeat(121)]), { db });
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /120 caracteres/);
  assert.equal(db.inserted.length, 0);
});
