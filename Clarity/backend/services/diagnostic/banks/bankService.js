import { randomUUID } from 'node:crypto';

import { cleanPositionName, findPosition, normalizePositionKey } from '../../../utils/positionKey.js';
import { sanitizeDetails } from './auditEvents.js';
import { bankJobDedupeKey, variantsFor } from './jobPolicy.js';

/**
 * Operaciones de Developer sobre los bancos de preguntas: ver la planta por cargo, pedir que se generen los
 * bancos y retirarlos. Cada banco es de UNA empresa y UN cargo; si la empresa no tiene contexto suficiente, se genera solo con el cargo. No genera nada por sí mismo: encola trabajos que ejecuta el proceso de la cola
 * (generationWorker.js). Ver DISENO_EXAMENES_AUTOMATICOS.md, secciones 5.1 y 5.2.
 */
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

const BANK_ORIGINS = ['bulk_button', 'new_position', 'retry'];
const MAX_REASON_LENGTH = 200;
const MAX_PENDING_JOBS = 400;
const isActive = (bank) => bank.status === 'generating' || bank.status === 'ready';

/**
 * @param {{
 *   repo: object, audit: { record: Function },
 *   loadCompanyContext: (organizationId: string) => Promise<object|null>,
 *   buildBrief: (context: object|null) => object,
 *   listPositions?: (organizationId: string) => Promise<{ name: string }[]>,
 *   newId?: () => string,
 * }} deps
 */
export function createBankService({ repo, audit, loadCompanyContext, buildBrief, listPositions = async () => [], newId = randomUUID, maxPendingJobs = MAX_PENDING_JOBS }) {
  // Tope global de trabajos en espera o en curso: evita llenar la cola (y gastar la cuota de Gemini) por un clic repetido o un abuso.
  async function ensureQueueHasRoom() {
    if ((await repo.countPendingJobs()) >= maxPendingJobs) {
      throw fail(429, 'QUEUE_FULL', 'Hay muchos exámenes en preparación. Espera a que avance la cola e intenta de nuevo.');
    }
  }

  async function requireCompany(companyId) {
    const company = await repo.getCompany(companyId);
    if (!company) throw fail(404, 'COMPANY_NOT_FOUND', 'No encontramos esa empresa.');
    return company;
  }

  /**
   * Cargos de la planta con cuántas personas tiene cada uno. Mezcla lo que registró la empresa (planta en Excel)
   * con las cuentas ya creadas; una persona cuenta una sola vez (por correo) y su cargo confirmado manda.
   * No cuentan las cuentas inactivas ni las de Developer, ni las personas sin cargo.
   */
  async function rosterOf(company) {
    const [records, users, catalog] = await Promise.all([
      repo.listEmployeeRecords(company.id),
      repo.listCompanyUsers(company.id),
      listPositions(company.workos_organization_id),
    ]);

    const people = new Map();
    for (const record of records) {
      const email = String(record.email ?? '').trim().toLowerCase();
      if (email) people.set(email, record.cargo);
    }
    for (const user of users) {
      const email = String(user.email ?? '').trim().toLowerCase();
      if (!email) continue;
      if (user.status === 'inactive' || user.role === 'Developer') { people.delete(email); continue; }
      people.set(email, cleanPositionName(user.cargo) || people.get(email));
    }

    const groups = new Map();
    for (const rawCargo of people.values()) {
      const name = cleanPositionName(rawCargo);
      const key = normalizePositionKey(name);
      if (!key) continue;
      const group = groups.get(key) ?? { positionKey: key, people: 0, spellings: new Map() };
      group.people += 1;
      group.spellings.set(name, (group.spellings.get(name) ?? 0) + 1);
      groups.set(key, group);
    }

    // Nombre para mostrar: el del catálogo si el cargo está en él; si no, la escritura más usada.
    const displayName = (group) => findPosition(catalog, group.positionKey)?.name
      ?? [...group.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];

    return [...groups.values()]
      .map((group) => ({ positionKey: group.positionKey, name: displayName(group), people: group.people }))
      .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name));
  }

  /** El resumen del contexto de la empresa (sin el texto del resumen): si es suficiente, el banco se ambienta en la empresa. */
  async function companyContextOf(company) {
    const context = await loadCompanyContext(company.workos_organization_id);
    return { context, ...buildBrief(context) };
  }

  /** De varios bancos de un mismo cargo, el que importa mostrar: el activo; si no, el último que falló. */
  const relevantBank = (banks) => banks.find(isActive) ?? banks.find((bank) => bank.status === 'failed') ?? null;

  async function describeBank(bank) {
    if (!bank) return null;
    const variants = await repo.listVariants(bank.id);
    return {
      id: bank.id, status: bank.status, usesContext: Boolean(bank.context_snapshot_id),
      variants: { expected: bank.variants_expected, ready: variants.filter((variant) => variant.status === 'ready').length },
      createdAt: bank.created_at, readyAt: bank.ready_at,
    };
  }

  /** La planta de la empresa por cargo, con el estado del banco de cada uno. */
  async function summarizeRoster(companyId) {
    const company = await requireCompany(companyId);
    const [entries, banks, brief] = await Promise.all([rosterOf(company), repo.listBanks({ companyId: company.id }), companyContextOf(company)]);

    const positions = await Promise.all(entries.map(async (entry) => {
      const bank = relevantBank(banks.filter((item) => item.position_key === entry.positionKey));
      return { ...entry, state: bank?.status ?? 'none', bank: await describeBank(bank) };
    }));

    return {
      company: { id: company.id, name: company.name },
      context: { used: brief.used, reason: brief.reason, source: brief.source },
      positions,
    };
  }

  async function createBankWithJobs({ company, entry, snapshot, requestedBy, requestedVia, correlationId }) {
    const variants = variantsFor(entry.people);
    const bank = await repo.insertBank({
      company_id: company.id,
      position_key: entry.positionKey,
      position_name: entry.name,
      status: 'generating',
      context_snapshot_id: snapshot?.id ?? null, // sin contexto suficiente el banco se genera solo con el cargo
      variants_expected: variants,
      created_by: requestedBy,
      requested_via: requestedVia,
    });

    const jobIds = [];
    for (let variantNo = 1; variantNo <= variants; variantNo += 1) {
      jobIds.push(await repo.enqueueJob({
        kind: 'bank_variant', companyId: company.id, bankId: bank.id, variantNo, positionKey: entry.positionKey,
        dedupeKey: bankJobDedupeKey(bank.id, variantNo), priority: 1, requestedBy, requestedVia, correlationId,
      }));
    }

    await audit.record({
      correlationId, actorType: requestedBy ? 'developer' : 'system', actorId: requestedBy, companyId: company.id,
      subjectType: 'bank', subjectId: bank.id, action: 'bank_generation_requested',
      details: { position_key: entry.positionKey, variants, people: entry.people, via: requestedVia, with_context: Boolean(snapshot), context_hash: snapshot?.context_hash ?? null },
    });
    return { bank, jobIds };
  }

  async function ensureSnapshot({ company, brief, requestedBy, correlationId }) {
    const found = await repo.findSnapshot(company.id, brief.hash);
    if (found) return found;
    const { row, created } = await repo.insertSnapshot({ company_id: company.id, context_hash: brief.hash, source: brief.source, brief: brief.brief });
    if (created) {
      await audit.record({
        correlationId, actorType: requestedBy ? 'developer' : 'system', actorId: requestedBy, companyId: company.id,
        subjectType: 'company', subjectId: company.id, action: 'context_snapshot_created', details: { context_hash: brief.hash, source: brief.source },
      });
    }
    return row;
  }

  /**
   * Pide los bancos de los cargos de la planta (todos, o los de `positionKeys`). Es idempotente: pedir dos veces lo
   * mismo no duplica bancos ni trabajos. Con contexto suficiente el banco se ambienta en la empresa; si no, se genera solo con el cargo.
   */
  async function requestBankGeneration({ companyId, positionKeys = null, requestedBy = null, requestedVia = 'bulk_button', correlationId = newId() }) {
    if (!BANK_ORIGINS.includes(requestedVia)) throw fail(400, 'INVALID_ORIGIN', 'Origen de la solicitud no válido.');
    const company = await requireCompany(companyId);
    await ensureQueueHasRoom();
    const [entries, brief] = await Promise.all([rosterOf(company), companyContextOf(company)]);

    const wanted = positionKeys ? new Set(positionKeys.map(normalizePositionKey).filter(Boolean)) : null;
    const results = [];
    if (wanted) {
      for (const key of wanted) if (!entries.some((entry) => entry.positionKey === key)) results.push({ positionKey: key, name: null, action: 'not_in_roster' });
    }

    const snapshot = brief.used ? await ensureSnapshot({ company, brief, requestedBy, correlationId }) : null;

    for (const entry of entries.filter((item) => !wanted || wanted.has(item.positionKey))) {
      const existing = await repo.findActiveBank({ companyId: company.id, positionKey: entry.positionKey });
      if (existing) {
        // Ya está listo, pero se generó con otro contexto (o sin él): no se cambia solo, Developer decide si lo regenera.
        const stale = existing.status === 'ready' && (existing.context_snapshot_id ?? null) !== (snapshot?.id ?? null);
        results.push({
          positionKey: entry.positionKey, name: entry.name, bankId: existing.id,
          action: existing.status === 'ready' ? (stale ? 'stale_context_kept' : 'already_ready') : 'already_generating',
        });
        continue;
      }
      try {
        const { bank, jobIds } = await createBankWithJobs({ company, entry, snapshot, requestedBy, requestedVia, correlationId });
        results.push({ positionKey: entry.positionKey, name: entry.name, bankId: bank.id, action: 'enqueued', jobs: jobIds.filter(Boolean).length });
      } catch (error) {
        if (error?.code !== '23505') throw error;
        // Otra petición creó el banco entre mirar y crear: no es un error, ya está en marcha.
        results.push({ positionKey: entry.positionKey, name: entry.name, action: 'already_generating' });
      }
    }
    return { correlationId, context: { used: brief.used, reason: brief.reason, source: brief.source }, results };
  }

  /** Retira un banco (no se usará para nuevas asignaciones) y cancela lo que aún no empezó. No toca exámenes ya entregados. */
  async function retireBank({ bankId, retiredBy, reason, correlationId = newId() }) {
    const why = cleanPositionName(reason);
    if (why.length < 3 || why.length > MAX_REASON_LENGTH) throw fail(400, 'INVALID_REASON', `Escribe el motivo (entre 3 y ${MAX_REASON_LENGTH} caracteres).`);
    // El motivo queda en el registro de eventos, que no admite correos: se valida antes de cambiar nada.
    try { sanitizeDetails({ reason: why }); } catch { throw fail(400, 'INVALID_REASON', 'El motivo no puede incluir correos electrónicos.'); }
    const bank = await repo.getBank(bankId);
    if (!bank) throw fail(404, 'BANK_NOT_FOUND', 'No encontramos ese banco.');
    if (bank.status === 'retired') throw fail(409, 'BANK_ALREADY_RETIRED', 'Ese banco ya estaba retirado.');

    const cancelled = await repo.cancelPendingJobsForBank(bank.id);
    await repo.updateBank(bank.id, { status: 'retired', retired_at: new Date().toISOString(), retired_by: retiredBy, retired_reason: why });
    await audit.record({
      correlationId, actorType: 'developer', actorId: retiredBy, companyId: bank.company_id,
      subjectType: 'bank', subjectId: bank.id, action: 'bank_retired', details: { previous_status: bank.status, jobs_cancelled: cancelled, reason: why },
    });
    return { bankId: bank.id, jobsCancelled: cancelled };
  }

  return { summarizeRoster, requestBankGeneration, retireBank, rosterOf };
}
