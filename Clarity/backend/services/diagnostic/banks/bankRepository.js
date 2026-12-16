import { supabase } from '../../../config/supabase.js';
import { fetchAllPages } from '../../../utils/fetchAllPages.js';
import { CARGO_COLUMN } from '../../people/userPosition.js';

/**
 * Acceso a datos de los bancos de preguntas, la cola de generación y la trazabilidad.
 * Los servicios dependen de esta interfaz (hay una versión en memoria en test/helpers), no de Supabase.
 */
const BANK_COLUMNS = 'id, company_id, position_key, position_name, status, skill_ids, context_snapshot_id, variants_expected, created_by, requested_via, created_at, ready_at, retired_at, retired_by, retired_reason';
const VARIANT_COLUMNS = 'id, bank_id, variant_no, status, ready_at, created_at';
const QUESTION_COLUMNS = 'id, variant_id, skill_id, order_index, question_text, options, correct_index, rationale, facet, difficulty, flagged_at, flag_reason, retired_at';
const JOB_COLUMNS = 'id, kind, company_id, bank_id, variant_no, user_id, position_key, dedupe_key, priority, status, attempts, max_attempts, next_attempt_at, locked_by, locked_until, error_code, error_detail, requested_by, requested_via, correlation_id, created_at, started_at, finished_at';
const EVENT_COLUMNS = 'id, occurred_at, correlation_id, actor_type, actor_id, company_id, subject_type, subject_id, action, details';
const RUN_COLUMNS = 'id, job_id, model, prompt_version, context_hash, outcome, skills_requested, skills_accepted, reject_reasons, duration_ms, retry_after_seconds, started_at';
const SETTINGS_COLUMNS = 'company_id, auto_publish, paused_at, paused_by, paused_reason, updated_at';
const ACTIVE_BANK_STATUSES =['generating', 'ready'];
const PENDING_JOB_STATUSES = ['queued', 'retrying', 'waiting_quota', 'held'];

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

// Los `.in()` con muchos ids hacen una dirección demasiado larga: se piden en grupos.
const IN_CHUNK = 100;
const chunk = (items) => Array.from({ length: Math.ceil(items.length / IN_CHUNK) }, (_, index) => items.slice(index * IN_CHUNK, (index + 1) * IN_CHUNK));

export function createSupabaseBankRepository({ db = supabase } = {}) {
  const repo = {
    // ─── Empresa y planta ───────────────────────────────────────────────────────────────────────
    async getCompany(id) {
      return unwrap(await db.from('companies').select('id, name, workos_organization_id, admins_train').eq('id', id).maybeSingle());
    },

    // Cargo que registró la empresa para cada correo de su planta.
    async listEmployeeRecords(companyId) {
      return fetchAllPages(() => db.from('company_roster').select('email, ...company_positions!company_roster_position_fkey(cargo:name)').eq('company_id', companyId).order('id'));
    },

    // Personas con cuenta en la empresa (public.users) y su cargo confirmado.
    async listCompanyUsers(companyId) {
      return fetchAllPages(() => db.from('users').select(`id, email, cargo_status:position_status, status, role, ${CARGO_COLUMN}`).eq('company_id', companyId).order('id'));
    },

    // Una persona con lo que hace falta para decidir si recibe examen y de qué cargo.
    async getUser(userId) {
      return unwrap(await db.from('users').select(`id, email, full_name, company_id, cargo_status:position_status, status, role, ${CARGO_COLUMN}`).eq('id', userId).maybeSingle());
    },


    // ─── Contexto de la empresa usado ───────────────────────────────────────────────────────────
    async findSnapshot(companyId, contextHash) {
      return unwrap(await db.from('diagnostic_context_snapshots').select('id, company_id, context_hash, source, brief, created_at').eq('company_id', companyId).eq('context_hash', contextHash).maybeSingle());
    },

    // Idempotente: si ya existe devuelve esa fila (otra petición pudo crearla en paralelo).
    async insertSnapshot(row) {
      const { data, error } = await db.from('diagnostic_context_snapshots').insert(row).select('id, company_id, context_hash, source, brief, created_at').single();
      if (!error) return { row: data, created: true };
      if (error.code !== '23505') throw error;
      return { row: await repo.findSnapshot(row.company_id, row.context_hash), created: false };
    },

    async getSnapshot(id) {
      return unwrap(await db.from('diagnostic_context_snapshots').select('id, company_id, context_hash, source, brief, created_at').eq('id', id).maybeSingle());
    },

    // ─── Bancos ─────────────────────────────────────────────────────────────────────────────────
    async findActiveBank({ companyId, positionKey }) {
      return unwrap(await db.from('diagnostic_banks').select(BANK_COLUMNS).eq('company_id', companyId).eq('position_key', positionKey).in('status', ACTIVE_BANK_STATUSES).maybeSingle());
    },

    // Si ya hay un banco activo para ese cargo, el índice único responde 23505 y el error sube tal cual.
    async insertBank(row) {
      return unwrap(await db.from('diagnostic_banks').insert(row).select(BANK_COLUMNS).single());
    },

    async getBank(id) {
      return unwrap(await db.from('diagnostic_banks').select(BANK_COLUMNS).eq('id', id).maybeSingle());
    },

    async updateBank(id, patch) {
      return unwrap(await db.from('diagnostic_banks').update(patch).eq('id', id).select(BANK_COLUMNS).maybeSingle());
    },

    // Los bancos de la empresa, en cualquier estado.
    async listBanks({ companyId }) {
      return unwrap(await db.from('diagnostic_banks').select(BANK_COLUMNS).eq('company_id', companyId).order('created_at', { ascending: false })) || [];
    },

    // Fija las competencias del banco solo si aún no las tiene (dos trabajos no se pisan).
    async setBankSkillsIfEmpty(bankId, skillIds) {
      const data = unwrap(await db.from('diagnostic_banks').update({ skill_ids: skillIds }).eq('id', bankId).is('skill_ids', null).select('id'));
      return (data || []).length > 0;
    },

    // ─── Variantes y preguntas ──────────────────────────────────────────────────────────────────
    async ensureVariant(bankId, variantNo) {
      unwrap(await db.from('diagnostic_bank_variants').upsert({ bank_id: bankId, variant_no: variantNo }, { onConflict: 'bank_id,variant_no', ignoreDuplicates: true }));
      return repo.getVariant(bankId, variantNo);
    },

    async getVariant(bankId, variantNo) {
      return unwrap(await db.from('diagnostic_bank_variants').select(VARIANT_COLUMNS).eq('bank_id', bankId).eq('variant_no', variantNo).maybeSingle());
    },

    async getVariantById(id) {
      return unwrap(await db.from('diagnostic_bank_variants').select(VARIANT_COLUMNS).eq('id', id).maybeSingle());
    },

    async updateVariant(id, patch) {
      return unwrap(await db.from('diagnostic_bank_variants').update(patch).eq('id', id).select(VARIANT_COLUMNS).maybeSingle());
    },

    async listVariants(bankId) {
      return unwrap(await db.from('diagnostic_bank_variants').select(VARIANT_COLUMNS).eq('bank_id', bankId).order('variant_no')) || [];
    },

    // Repetir el insert de una competencia que ya se guardó no la duplica (índice único variante + posición).
    async insertBankQuestions(rows) {
      if (!rows.length) return;
      unwrap(await db.from('diagnostic_bank_questions').upsert(rows, { onConflict: 'variant_id,order_index', ignoreDuplicates: true }));
    },

    async listBankQuestions(variantIds) {
      if (!variantIds.length) return [];
      const groups = await Promise.all(chunk(variantIds).map(async (ids) => unwrap(await db.from('diagnostic_bank_questions').select(QUESTION_COLUMNS).in('variant_id', ids).order('order_index')) || []));
      return groups.flat().sort((a, b) => a.order_index - b.order_index);
    },

    async getBankQuestion(id) {
      return unwrap(await db.from('diagnostic_bank_questions').select(QUESTION_COLUMNS).eq('id', id).maybeSingle());
    },

    async updateBankQuestion(id, patch) {
      return unwrap(await db.from('diagnostic_bank_questions').update(patch).eq('id', id).select(QUESTION_COLUMNS).maybeSingle());
    },

    // ─── Cola ───────────────────────────────────────────────────────────────────────────────────
    // Devuelve el id del trabajo creado, o null si ya había uno activo con la misma llave.
    async enqueueJob({ kind, companyId = null, bankId = null, variantNo = null, userId = null, positionKey = null, dedupeKey, priority = 1, requestedBy = null, requestedVia, correlationId }) {
      return unwrap(await db.rpc('enqueue_diagnostic_job', {
        p_kind: kind, p_company_id: companyId, p_bank_id: bankId, p_variant_no: variantNo, p_user_id: userId, p_position_key: positionKey,
        p_dedupe_key: dedupeKey, p_priority: priority, p_requested_by: requestedBy, p_requested_via: requestedVia, p_correlation_id: correlationId,
      }));
    },

    // Toma el siguiente trabajo listo y lo arrienda. Devuelve null si no hay ninguno.
    async claimJob(worker, leaseSeconds) {
      const rows = unwrap(await db.rpc('claim_diagnostic_job', { p_worker: worker, p_lease_seconds: leaseSeconds }));
      return Array.isArray(rows) ? rows[0] ?? null : rows ?? null;
    },

    async getJob(id) {
      return unwrap(await db.from('diagnostic_generation_jobs').select(JOB_COLUMNS).eq('id', id).maybeSingle());
    },

    async updateJob(id, patch) {
      return unwrap(await db.from('diagnostic_generation_jobs').update(patch).eq('id', id).select(JOB_COLUMNS).maybeSingle());
    },

    // Cancela lo que aún no empezó (un trabajo en curso lo detecta solo al guardar, porque el banco ya está retirado).
    async cancelPendingJobsForBank(bankId) {
      const data = unwrap(await db.from('diagnostic_generation_jobs').update({ status: 'cancelled', finished_at: new Date().toISOString() }).eq('bank_id', bankId).in('status', PENDING_JOB_STATUSES).select('id'));
      return (data || []).length;
    },

    async listJobs({ companyId = null, bankId = null, statuses = null } = {}) {
      let query = db.from('diagnostic_generation_jobs').select(JOB_COLUMNS).order('created_at', { ascending: false }).limit(500);
      if (companyId) query = query.eq('company_id', companyId);
      if (bankId) query = query.eq('bank_id', bankId);
      if (statuses) query = query.in('status', statuses);
      return unwrap(await query) || [];
    },

    // Cuántos trabajos hay en espera o en curso en toda la cola (tope contra abusos).
    async countPendingJobs() {
      const { count, error } = await db.from('diagnostic_generation_jobs').select('id', { count: 'exact', head: true }).in('status', [...PENDING_JOB_STATUSES.filter((status) => status !== 'held'), 'running']);
      if (error) throw error;
      return count ?? 0;
    },

    // ─── Trazabilidad y cuota ───────────────────────────────────────────────────────────────────
    async insertRun(row) {
      unwrap(await db.from('diagnostic_generation_runs').insert(row));
    },

    async getQuotaPause(provider) {
      const row = unwrap(await db.from('ai_quota_state').select('paused_until').eq('provider', provider).maybeSingle());
      return row?.paused_until ?? null;
    },

    async setQuotaPause(provider, pausedUntil, reason) {
      unwrap(await db.from('ai_quota_state').upsert({ provider, paused_until: pausedUntil, reason, updated_at: new Date().toISOString() }, { onConflict: 'provider' }));
    },

    async listRunsForJobs(jobIds) {
      if (!jobIds.length) return [];
      const groups = await Promise.all(chunk(jobIds).map(async (ids) => unwrap(await db.from('diagnostic_generation_runs').select(RUN_COLUMNS).in('job_id', ids).order('started_at')) || []));
      return groups.flat();
    },

    // Registro filtrable, el más reciente primero. `subjectIds` busca por cualquier cosa del banco (banco, variantes, trabajos).
    async listEvents({ companyId = null, action = null, subjectIds = null, since = null, limit = 100 } = {}) {
      if (subjectIds && !subjectIds.length) return [];
      let query = db.from('audit_events').select(EVENT_COLUMNS).order('id', { ascending: false }).limit(limit);
      if (companyId) query = query.eq('company_id', companyId);
      if (action) query = query.eq('action', action);
      if (since) query = query.gte('occurred_at', since);
      if (subjectIds) query = query.in('subject_id', subjectIds);
      return unwrap(await query) || [];
    },

    async getCompanySettings(companyId) {
      return unwrap(await db.from('diagnostic_company_settings').select(SETTINGS_COLUMNS).eq('company_id', companyId).maybeSingle());
    },

    async upsertCompanySettings(row) {
      return unwrap(await db.from('diagnostic_company_settings').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'company_id' }).select(SETTINGS_COLUMNS).single());
    },

    // Nombre de quien hizo algo; solo lo ve el equipo de Clarity (la pantalla es de Developer).
    async listUserNames(ids) {
      if (!ids.length) return [];
      const groups = await Promise.all(chunk(ids).map(async (part) => unwrap(await db.from('users').select('id, full_name').in('id', part)) || []));
      return groups.flat();
    },

    async insertEvent(row) {
      unwrap(await db.from('audit_events').insert(row));
    },
  };
  return repo;
}
