import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllPages } from '../services/courseManagementService.js';

test('la lista de empresas o cursos no se corta en el límite de resultados de la API', async () => {
  const records = Array.from({ length: 1205 }, (_, id) => ({ id }));
  const ranges = [];
  const rows = await fetchAllPages(() => ({ range: async (from, to) => {
    ranges.push([from, to]);
    return { data: records.slice(from, to + 1), error: null };
  } }), 500);
  assert.equal(rows.length, 1205);
  assert.deepEqual(ranges, [[0, 499], [500, 999], [1000, 1499]]);
  assert.equal(rows[1204].id, 1204);
});
