import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFixtures, loadSchema } from './helpers/schema.js';

let db;
let f;

/** Un trabajo de asignación con los campos que la prueba quiera fijar (estado, prioridad, fechas, arriendo). */
async function job(fields = {}) {
  const company = await f.company();
  const person = await f.user(company.id);
  return f.one(
    `insert into diagnostic_generation_jobs (kind, company_id, user_id, dedupe_key, priority, status, created_at, next_attempt_at, locked_until, attempts, requested_via, correlation_id)
     values ('assignment', $1, $2, $3, $4, $5, $6, $7, $8, $9, 'retry', $10) returning id`,
    [company.id, person.id, `job:${randomUUID()}`, fields.priority ?? 1, fields.status ?? 'queued', fields.createdAt ?? new Date().toISOString(),
      fields.nextAttemptAt ?? new Date(Date.now() - 1000).toISOString(), fields.lockedUntil ?? null, fields.attempts ?? 0, randomUUID()],
  );
}

const claim = async () => (await f.rows(`select id, status, attempts, locked_by from claim_diagnostic_job('worker-1', 60)`))[0] ?? null;

describe('cola del examen diagnóstico', () => {
  beforeAll(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  beforeEach(async () => {
    await db.exec(`delete from diagnostic_generation_jobs`);
  });

  it('toma primero los de prioridad 0, luego por antigüedad, y no entrega el mismo dos veces', async () => {
    const old = await job({ createdAt: '2026-01-01T00:00:00Z' });
    const urgent = await job({ priority: 0, createdAt: '2026-06-01T00:00:00Z' });
    const recent = await job({ createdAt: '2026-03-01T00:00:00Z' });
    const order = [await claim(), await claim(), await claim(), await claim()].map((row) => row?.id ?? null);
    expect(order).toEqual([urgent.id, old.id, recent.id, null]);
  });

  it('no toma trabajos programados a futuro ni retenidos, pero sí los de espera por cuota ya vencidos', async () => {
    await job({ nextAttemptAt: new Date(Date.now() + 3_600_000).toISOString() });
    await job({ status: 'held' });
    const quota = await job({ status: 'waiting_quota' });
    expect((await claim())?.id).toBe(quota.id);
    expect(await claim()).toBeNull();
  });

  it('un trabajo en curso con el arriendo vigente no se toma; vencido, se recupera y cuenta como intento', async () => {
    await job({ status: 'running', lockedUntil: new Date(Date.now() + 3_600_000).toISOString() });
    const stale = await job({ status: 'running', lockedUntil: new Date(Date.now() - 1000).toISOString(), attempts: 1 });
    expect(await claim()).toMatchObject({ id: stale.id, status: 'running', attempts: 2, locked_by: 'worker-1' });
    expect(await claim()).toBeNull();
  });

  it('un trabajo de banco necesita banco y variante; uno de asignación necesita persona', async () => {
    const company = await f.company();
    await expect(db.query(
      `insert into diagnostic_generation_jobs (kind, company_id, dedupe_key, requested_via, correlation_id) values ('bank_variant', $1, 'k1', 'retry', $2)`,
      [company.id, randomUUID()],
    )).rejects.toThrow();
    await expect(db.query(
      `insert into diagnostic_generation_jobs (kind, company_id, dedupe_key, requested_via, correlation_id) values ('assignment', $1, 'k2', 'retry', $2)`,
      [company.id, randomUUID()],
    )).rejects.toThrow();
  });
});

describe('bancos de preguntas', () => {
  beforeAll(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  const bank = (companyId, status = 'generating', key = 'analista') => db.query(
    `insert into diagnostic_banks (company_id, position_key, position_name, status, variants_expected, requested_via)
     values ($1, $2, 'Analista', $3, 1, 'bulk_button')`,
    [companyId, key, status],
  );

  it('solo hay un banco activo por empresa y cargo; otra empresa o un banco retirado no estorban', async () => {
    const company = await f.company();
    const other = await f.company();
    await bank(company.id, 'retired');
    await bank(company.id);
    await expect(bank(company.id, 'ready')).rejects.toMatchObject({ code: '23505' });
    await bank(other.id);
    await bank(company.id, 'generating', 'gerente');
  });

  it('se genera sin contexto de la empresa cuando no lo hay', async () => {
    const company = await f.company();
    await bank(company.id, 'generating', 'contador');
    expect(await f.one(`select context_snapshot_id from diagnostic_banks where company_id = $1`, [company.id])).toEqual({ context_snapshot_id: null });
  });
});
