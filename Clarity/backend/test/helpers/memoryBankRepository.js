import { randomUUID } from 'node:crypto';

/**
 * Repositorio en memoria con la misma interfaz que el de Supabase
 * (services/diagnostic/banks/bankRepository.js). Solo para pruebas.
 * Replica las reglas que el esquema de la base ya hace cumplir (y que sus pruebas comprueban):
 * un banco activo por empresa y cargo, una llave de trabajo activa, la toma de trabajos por prioridad y antigüedad
 * con arrendamiento, y los eventos que solo se agregan.
 */
const ACTIVE_BANK = ['generating', 'ready'];
const ACTIVE_JOB = ['queued', 'running', 'waiting_quota', 'retrying', 'held'];
const CLAIMABLE = ['queued', 'retrying', 'waiting_quota'];

export function createMemoryBankRepository({ now = () => Date.now(), companies = [], employeeRecords = {}, users = {} } = {}) {
  const state = { snapshots: [], banks: [], variants: [], questions: [], jobs: [], runs: [], events: [], quota: {}, settings: [], userNames: {} };
  const iso = (ms = now()) => new Date(ms).toISOString();
  const copy = (row) => (row ? JSON.parse(JSON.stringify(row)) : null);
  const duplicate = () => Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });

  const repo = {
    state,
    // Las personas (por empresa) tal como las ve el repositorio: las pruebas cambian su cargo o su estado aquí.
    usersByCompany: users,
    failNextEventInsert: 0,

    async getCompany(id) { return copy(companies.find((company) => company.id === id)); },
    async listEmployeeRecords(companyId) { return copy(employeeRecords[companyId] ?? []); },
    async listCompanyUsers(companyId) { return copy(users[companyId] ?? []); },
    async getUser(userId) { return copy(Object.values(users).flat().find((user) => user.id === userId)); },

    async findSnapshot(companyId, hash) { return copy(state.snapshots.find((s) => s.company_id === companyId && s.context_hash === hash)); },
    async insertSnapshot(row) {
      const existing = state.snapshots.find((s) => s.company_id === row.company_id && s.context_hash === row.context_hash);
      if (existing) return { row: copy(existing), created: false };
      const created = { id: randomUUID(), created_at: iso(), ...row };
      state.snapshots.push(created);
      return { row: copy(created), created: true };
    },
    async getSnapshot(id) { return copy(state.snapshots.find((s) => s.id === id)); },

    async findActiveBank({ companyId, positionKey }) {
      return copy(state.banks.find((b) => b.company_id === companyId && b.position_key === positionKey && ACTIVE_BANK.includes(b.status)));
    },
    async insertBank(row) {
      const clash = state.banks.some((b) => b.company_id === row.company_id && b.position_key === row.position_key && ACTIVE_BANK.includes(b.status));
      if (clash && ACTIVE_BANK.includes(row.status ?? 'generating')) throw duplicate();
      const bank = { id: randomUUID(), status: 'generating', skill_ids: null, company_id: null, context_snapshot_id: null, created_at: iso(), ready_at: null, retired_at: null, retired_by: null, retired_reason: null, ...row };
      state.banks.push(bank);
      return copy(bank);
    },
    async getBank(id) { return copy(state.banks.find((b) => b.id === id)); },
    async updateBank(id, patch) {
      const bank = state.banks.find((b) => b.id === id);
      if (!bank) return null;
      Object.assign(bank, patch);
      return copy(bank);
    },
    async listBanks({ companyId }) { return copy(state.banks.filter((b) => b.company_id === companyId)); },
    async setBankSkillsIfEmpty(bankId, ids) {
      const bank = state.banks.find((b) => b.id === bankId);
      if (!bank || (bank.skill_ids && bank.skill_ids.length)) return false;
      bank.skill_ids = ids;
      return true;
    },

    async ensureVariant(bankId, variantNo) {
      let variant = state.variants.find((v) => v.bank_id === bankId && v.variant_no === variantNo);
      if (!variant) { variant = { id: randomUUID(), bank_id: bankId, variant_no: variantNo, status: 'generating', ready_at: null, created_at: iso() }; state.variants.push(variant); }
      return copy(variant);
    },
    async getVariant(bankId, variantNo) { return copy(state.variants.find((v) => v.bank_id === bankId && v.variant_no === variantNo)); },
    async getVariantById(id) { return copy(state.variants.find((v) => v.id === id)); },
    async updateVariant(id, patch) {
      const variant = state.variants.find((v) => v.id === id);
      if (!variant) return null;
      Object.assign(variant, patch);
      return copy(variant);
    },
    async listVariants(bankId) { return copy(state.variants.filter((v) => v.bank_id === bankId).sort((a, b) => a.variant_no - b.variant_no)); },

    async insertBankQuestions(rows) {
      for (const row of rows) {
        if (state.questions.some((q) => q.variant_id === row.variant_id && q.order_index === row.order_index)) continue; // ignora duplicadas
        state.questions.push({ id: randomUUID(), flagged_at: null, retired_at: null, rationale: null, facet: null, difficulty: null, created_at: iso(), ...row });
      }
    },
    async listBankQuestions(variantIds) {
      return copy(state.questions.filter((q) => variantIds.includes(q.variant_id)).sort((a, b) => a.order_index - b.order_index));
    },

    async getBankQuestion(id) { return copy(state.questions.find((q) => q.id === id)); },
    async updateBankQuestion(id, patch) {
      const question = state.questions.find((q) => q.id === id);
      if (!question) return null;
      Object.assign(question, patch);
      return copy(question);
    },

    async enqueueJob({ kind, companyId = null, bankId = null, variantNo = null, userId = null, positionKey = null, dedupeKey, priority = 1, requestedBy = null, requestedVia, correlationId }) {
      if (state.jobs.some((j) => j.dedupe_key === dedupeKey && ACTIVE_JOB.includes(j.status))) return null;
      const job = {
        id: randomUUID(), kind, company_id: companyId, bank_id: bankId, variant_no: variantNo, user_id: userId, position_key: positionKey,
        dedupe_key: dedupeKey, priority, status: 'queued', attempts: 0, max_attempts: 5, next_attempt_at: iso(), locked_by: null, locked_until: null,
        error_code: null, error_detail: null, requested_by: requestedBy, requested_via: requestedVia, correlation_id: correlationId,
        created_at: iso(), started_at: null, finished_at: null,
      };
      state.jobs.push(job);
      return job.id;
    },
    async claimJob(worker, leaseSeconds) {
      const time = now();
      const ready = state.jobs
        .filter((j) => (CLAIMABLE.includes(j.status) && Date.parse(j.next_attempt_at) <= time) || (j.status === 'running' && Date.parse(j.locked_until) < time))
        .sort((a, b) => a.priority - b.priority || Date.parse(a.created_at) - Date.parse(b.created_at));
      const job = ready[0];
      if (!job) return null;
      if (job.status === 'running') job.attempts += 1;
      Object.assign(job, { status: 'running', locked_by: worker, locked_until: iso(time + leaseSeconds * 1000), started_at: job.started_at ?? iso(time) });
      return copy(job);
    },
    async getJob(id) { return copy(state.jobs.find((j) => j.id === id)); },
    async updateJob(id, patch) {
      const job = state.jobs.find((j) => j.id === id);
      if (!job) return null;
      Object.assign(job, patch);
      return copy(job);
    },
    async cancelPendingJobsForBank(bankId) {
      const pending = state.jobs.filter((j) => j.bank_id === bankId && ['queued', 'retrying', 'waiting_quota', 'held'].includes(j.status));
      pending.forEach((job) => Object.assign(job, { status: 'cancelled', finished_at: iso() }));
      return pending.length;
    },
    async listJobs({ companyId = null, bankId = null, statuses = null } = {}) {
      return copy(state.jobs
        .filter((j) => (!companyId || j.company_id === companyId) && (!bankId || j.bank_id === bankId) && (!statuses || statuses.includes(j.status)))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)));
    },
    async countPendingJobs() { return state.jobs.filter((j) => ACTIVE_JOB.includes(j.status) && j.status !== 'held').length; },

    async listRunsForJobs(jobIds) { return copy(state.runs.filter((r) => jobIds.includes(r.job_id))); },
    async listEvents({ companyId = null, action = null, subjectIds = null, since = null, limit = 100 } = {}) {
      if (subjectIds && !subjectIds.length) return [];
      const rows = state.events
        .filter((e) => (!companyId || e.company_id === companyId) && (!action || e.action === action) && (!subjectIds || subjectIds.includes(e.subject_id)) && (!since || Date.parse(e.occurred_at) >= Date.parse(since)))
        .sort((a, b) => b.id - a.id)
        .slice(0, limit);
      return copy(rows);
    },
    async getCompanySettings(companyId) { return copy(state.settings.find((s) => s.company_id === companyId)); },
    async upsertCompanySettings(row) {
      let found = state.settings.find((s) => s.company_id === row.company_id);
      if (!found) { found = { auto_publish: true, paused_at: null, paused_by: null, paused_reason: null }; state.settings.push(found); }
      Object.assign(found, row, { updated_at: iso() });
      return copy(found);
    },
    async listUserNames(ids) { return ids.filter((id) => state.userNames[id]).map((id) => ({ id, full_name: state.userNames[id] })); },
    async insertRun(row) { state.runs.push({ id: randomUUID(), started_at: iso(), ...row }); },
    async getQuotaPause(provider) { return state.quota[provider]?.paused_until ?? null; },
    async setQuotaPause(provider, untilIso, reason) { state.quota[provider] = { paused_until: untilIso, reason }; },
    async insertEvent(row) {
      if (repo.failNextEventInsert > 0) { repo.failNextEventInsert -= 1; throw new Error('no se pudo escribir el evento'); }
      state.events.push({ id: state.events.length + 1, occurred_at: iso(), ...row });
    },
  };
  return repo;
}
