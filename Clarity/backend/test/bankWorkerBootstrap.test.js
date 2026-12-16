import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkerConfig, startBankWorker } from '../services/diagnostic/banks/bankWorkerBootstrap.js';

test('la configuración tiene valores seguros por defecto', () => {
  assert.deepEqual(readWorkerConfig({}), { enabled: true, concurrency: 1, pollMs: 5000 });
});

test('la configuración se limita a rangos razonables y tolera basura', () => {
  assert.deepEqual(readWorkerConfig({ DIAGNOSTIC_WORKER_CONCURRENCY: '50', DIAGNOSTIC_WORKER_POLL_MS: '10' }), { enabled: true, concurrency: 3, pollMs: 1000 });
  assert.deepEqual(readWorkerConfig({ DIAGNOSTIC_WORKER_CONCURRENCY: '0', DIAGNOSTIC_WORKER_POLL_MS: 'abc' }), { enabled: true, concurrency: 1, pollMs: 5000 });
});

test('se puede apagar con DIAGNOSTIC_WORKER_ENABLED=false y detenerlo no hace nada', async () => {
  const messages = [];
  const worker = startBankWorker({ env: { DIAGNOSTIC_WORKER_ENABLED: 'FALSE' }, log: { log: (m) => messages.push(m), error: () => {} } });
  await worker.stop();
  assert.match(messages[0], /Apagado/);
});
