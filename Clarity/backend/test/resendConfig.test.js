import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Resend } from 'resend';
import { getResendClient } from '../config/resend.js';

test('sin RESEND_API_KEY el error dice qué variable configurar y dónde', () => {
  for (const env of [{}, { RESEND_API_KEY: '' }, { RESEND_API_KEY: '   ' }]) {
    assert.throws(() => getResendClient(env), /RESEND_API_KEY.*Clarity\/\.env/);
  }
});

test('con RESEND_API_KEY devuelve un cliente de Resend', () => {
  assert.ok(getResendClient({ RESEND_API_KEY: 're_clave_de_prueba' }) instanceof Resend);
});

test('ningún archivo del backend trae una clave de Resend escrita en el código', async () => {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const offenders = [];
  async function scan(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'test') continue;
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) await scan(full);
      else if (/\.(js|mjs|json|sql)$/.test(entry.name) && !/package(-lock)?\.json$/.test(entry.name)) {
        if (/\bre_[A-Za-z0-9_]{20,}\b/.test(await readFile(full, 'utf8'))) offenders.push(path.relative(root, full));
      }
    }
  }
  await scan(root);
  assert.deepEqual(offenders, []);
});
