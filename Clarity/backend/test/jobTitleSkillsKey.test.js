import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseDiagnosticRepository } from '../services/diagnostic/diagnosticRepository.js';

// DAT-06: la clave del cargo se guarda siempre en minúsculas y sin espacios sobrantes (script 0001 lo exige con un CHECK).
test('guardar habilidades de un cargo normaliza la clave', async () => {
  const upserts = [];
  const db = { from: () => ({ upsert: (row, options) => { upserts.push({ row, options }); return Promise.resolve({ data: null, error: null }); } }) };
  await createSupabaseDiagnosticRepository(db).upsertJobTitleSkills('  Contador Público ', ['s1']);
  assert.equal(upserts[0].row.job_title, 'contador público');
  assert.deepEqual(upserts[0].options, { onConflict: 'job_title' });
});
