import { randomUUID } from 'node:crypto';

import { cleanPositionName } from '../../../utils/positionKey.js';
import { AUDIT_ACTIONS, sanitizeDetails } from './auditEvents.js';

/**
 * Lo que Developer ve y hace sobre los bancos ya creados: detalle con su origen y trazabilidad, cola, marcar una pregunta,
 * regenerar un banco, pausar la publicación automática y el registro de eventos. Ver DISENO_EXAMENES_AUTOMATICOS.md, secciones 7 y 8.
 * Nada de lo que devuelve sale del equipo de Clarity: las rutas están detrás de `requireAdmin`.
 */
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

const MAX_REASON_LENGTH = 200;
const DEFAULT_EVENT_LIMIT = 100;
const MAX_EVENT_LIMIT = 200;
const MAX_QUEUE_ROWS = 100;
const PENDING = ['queued', 'running', 'waiting_quota', 'retrying', 'held'];

/** Motivo escrito por una persona: se limpia, se valida su largo y que pueda ir al registro de eventos (sin correos). */
function cleanReason(reason) {
  const text = cleanPositionName(reason);
  if (text.length < 3 || text.length > MAX_REASON_LENGTH) throw fail(400, 'INVALID_REASON', `Escribe el motivo (entre 3 y ${MAX_REASON_LENGTH} caracteres).`);
  try { sanitizeDetails({ reason: text }); } catch { throw fail(400, 'INVALID_REASON', 'El motivo no puede incluir correos electrónicos.'); }
  return text;
}

const toEvent = (row, names) => ({
  id: row.id, at: row.occurred_at, action: row.action, correlationId: row.correlation_id,
  actorType: row.actor_type, actorName: row.actor_id ? names.get(row.actor_id) ?? null : null,
  subjectType: row.subject_type, subjectId: row.subject_id, companyId: row.company_id, details: row.details ?? {},
});

const toJob = (job, bankNames) => ({
  id: job.id, bankId: job.bank_id, positionName: bankNames.get(job.bank_id) ?? null, variantNo: job.variant_no, status: job.status, priority: job.priority,
  attempts: job.attempts, maxAttempts: job.max_attempts, nextAttemptAt: job.next_attempt_at, errorCode: job.error_code,
  createdAt: job.created_at, startedAt: job.started_at, finishedAt: job.finished_at,
});

/**
 * @param {{
 *   repo: object, audit: { record: Function }, bankService: object,
 *   getSkills: (ids: string[]) => Promise<{ id: string, skill: string }[]>,
 *   now?: () => number,
 *   assignments?: { listAssignments: (bankId: string) => Promise<object[]>, positionCounts: (companyId: string) => Promise<Map<string, { assigned: number, waiting: number }>> },   // lo entregado a personas reales
 *   onPublicationResumed?: (companyId: string) => Promise<void>,   // al reanudar la publicación automática se entrega lo que quedó retenido
 * }} deps
 */
export function createBankAdminService({ repo, audit, bankService, getSkills, now = Date.now, assignments = null, onPublicationResumed = async () => {} }) {
  async function namesOf(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    return new Map((await repo.listUserNames(unique)).map((user) => [user.id, user.full_name]));
  }

  async function quotaState() {
    const until = await repo.getQuotaPause('gemini');
    return { pausedUntil: until && Date.parse(until) > now() ? until : null };
  }

  // ─── Publicación automática por empresa ────────────────────────────────────────────────────────
  async function getAutoPublish(companyId) {
    const row = await repo.getCompanySettings(companyId);
    const names = await namesOf([row?.paused_by]);
    return {
      enabled: row?.auto_publish ?? true,
      pausedAt: row?.paused_at ?? null, pausedReason: row?.paused_reason ?? null, pausedBy: row?.paused_by ? names.get(row.paused_by) ?? null : null,
    };
  }

  /** Pausar exige motivo (queda en el registro); reanudar no. Repetir el mismo estado no hace nada ni deja un evento. */
  async function setAutoPublish({ companyId, enabled, reason, actorId, correlationId = randomUUID() }) {
    if (typeof enabled !== 'boolean') throw fail(400, 'INVALID_STATE', 'Indica si la publicación automática queda activa o pausada.');
    const company = await repo.getCompany(companyId);
    if (!company) throw fail(404, 'COMPANY_NOT_FOUND', 'No encontramos esa empresa.');
    const current = await getAutoPublish(company.id);
    if (current.enabled === enabled) return current;

    const why = enabled ? null : cleanReason(reason);
    await repo.upsertCompanySettings({
      company_id: company.id, auto_publish: enabled,
      paused_at: enabled ? null : new Date(now()).toISOString(), paused_by: enabled ? null : actorId ?? null, paused_reason: why,
    });
    await audit.record({
      correlationId, actorType: 'developer', actorId: actorId ?? null, companyId: company.id, subjectType: 'company', subjectId: company.id,
      action: enabled ? 'auto_publish_resumed' : 'auto_publish_paused', details: enabled ? {} : { reason: why },
    });
    if (enabled) {
      try { await onPublicationResumed(company.id); } catch (error) { console.error('[bank-admin] No se pudo entregar lo retenido al reanudar:', error); }
    }
    return getAutoPublish(company.id);
  }

  // ─── Vista general de una empresa ──────────────────────────────────────────────────────────────
  async function overview(companyId) {
    const [roster, autoPublish, quota, jobs, counts] = await Promise.all([
      bankService.summarizeRoster(companyId), getAutoPublish(companyId), quotaState(), repo.listJobs({ companyId }),
      assignments ? assignments.positionCounts(companyId) : new Map(),
    ]);
    return {
      ...roster, autoPublish, quota,
      // Personas por cargo que ya recibieron su examen y las que siguen esperando (sin banco listo o con la publicación retenida).
      positions: roster.positions.map((position) => ({ ...position, delivered: counts.get(position.positionKey)?.assigned ?? 0, waiting: counts.get(position.positionKey)?.waiting ?? 0 })),
      queue: { pending: jobs.filter((job) => PENDING.includes(job.status) && job.status !== 'held').length, failed: jobs.filter((job) => job.status === 'failed').length },
    };
  }

  // ─── Cola ──────────────────────────────────────────────────────────────────────────────────────
  async function listQueue({ companyId = null } = {}) {
    const [jobs, banks, quota] = await Promise.all([repo.listJobs({ companyId }), companyId ? repo.listBanks({ companyId }) : [], quotaState()]);
    const bankNames = new Map(banks.map((bank) => [bank.id, bank.position_name]));
    const counts = {};
    for (const job of jobs) counts[job.status] = (counts[job.status] ?? 0) + 1;
    // Lo que sigue vivo primero, luego lo más reciente.
    const rank = (job) => (PENDING.includes(job.status) ? 0 : job.status === 'failed' ? 1 : 2);
    const ordered = [...jobs].sort((a, b) => rank(a) - rank(b) || Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, MAX_QUEUE_ROWS);
    return { quota, counts, jobs: ordered.map((job) => toJob(job, bankNames)) };
  }

  // ─── Detalle de un banco ───────────────────────────────────────────────────────────────────────
  async function getBankDetail(bankId) {
    const bank = await repo.getBank(bankId);
    if (!bank) throw fail(404, 'BANK_NOT_FOUND', 'No encontramos ese banco.');

    const [variants, jobs, snapshot] = await Promise.all([
      repo.listVariants(bank.id), repo.listJobs({ bankId: bank.id }), bank.context_snapshot_id ? repo.getSnapshot(bank.context_snapshot_id) : null,
    ]);
    const [questions, runs] = await Promise.all([repo.listBankQuestions(variants.map((variant) => variant.id)), repo.listRunsForJobs(jobs.map((job) => job.id))]);
    const skillIds = bank.skill_ids?.length ? bank.skill_ids : [...new Set(questions.map((question) => question.skill_id))];
    const skills = skillIds.length ? await getSkills(skillIds) : [];
    const skillName = new Map(skills.map((skill) => [skill.id, skill.skill]));

    const subjectIds = [bank.id, ...variants.map((variant) => variant.id), ...jobs.map((job) => job.id)];
    const events = await repo.listEvents({ subjectIds, limit: MAX_EVENT_LIMIT });
    const delivered = assignments ? await assignments.listAssignments(bank.id) : [];
    const names = await namesOf([bank.created_by, bank.retired_by, ...events.map((event) => event.actor_id)]);
    const variantNo = new Map(variants.map((variant) => [variant.id, variant.variant_no]));
    const jobById = new Map(jobs.map((job) => [job.id, job]));

    return {
      id: bank.id, status: bank.status, positionKey: bank.position_key, positionName: bank.position_name, companyId: bank.company_id,
      skills: skills.map((skill) => ({ id: skill.id, name: skill.skill })),
      origin: {
        requestedVia: bank.requested_via, createdAt: bank.created_at, createdBy: bank.created_by ? names.get(bank.created_by) ?? null : null,
        readyAt: bank.ready_at, retiredAt: bank.retired_at, retiredBy: bank.retired_by ? names.get(bank.retired_by) ?? null : null, retiredReason: bank.retired_reason,
      },
      context: snapshot ? { hash: snapshot.context_hash, source: snapshot.source, createdAt: snapshot.created_at, brief: snapshot.brief } : null,
      variants: variants.map((variant) => ({
        id: variant.id, variantNo: variant.variant_no, status: variant.status, readyAt: variant.ready_at,
        questions: questions.filter((question) => question.variant_id === variant.id).map((question) => ({
          id: question.id, skillId: question.skill_id, skillName: skillName.get(question.skill_id) ?? null, order: question.order_index,
          text: question.question_text, options: question.options, correctIndex: question.correct_index, rationale: question.rationale,
          facet: question.facet, difficulty: question.difficulty, flagged: Boolean(question.flagged_at), flagReason: question.flag_reason ?? null,
        })),
      })),
      jobs: jobs.map((job) => ({ ...toJob(job, new Map([[bank.id, bank.position_name]])), correlationId: job.correlation_id })),
      runs: runs.map((run) => ({
        id: run.id, variantNo: jobById.get(run.job_id)?.variant_no ?? null, model: run.model, promptVersion: run.prompt_version, outcome: run.outcome,
        requested: run.skills_requested?.length ?? 0, accepted: run.skills_accepted?.length ?? 0, rejectReasons: run.reject_reasons ?? null,
        durationMs: run.duration_ms, retryAfterSeconds: run.retry_after_seconds, at: run.started_at,
      })),
      assignments: delivered,
      events: events.map((event) => ({ ...toEvent(event, names), variantNo: variantNo.get(event.subject_id) ?? jobById.get(event.subject_id)?.variant_no ?? null })),
    };
  }

  // ─── Marcar una pregunta ───────────────────────────────────────────────────────────────────────
  /** Deja constancia de que una pregunta debe revisarse. No la quita del banco: eso se decide al regenerarlo. */
  async function flagQuestion({ questionId, flaggedBy, reason, correlationId = randomUUID() }) {
    const why = cleanReason(reason);
    const question = await repo.getBankQuestion(questionId);
    if (!question) throw fail(404, 'QUESTION_NOT_FOUND', 'No encontramos esa pregunta.');
    if (question.flagged_at) throw fail(409, 'ALREADY_FLAGGED', 'Esa pregunta ya estaba marcada.');
    const variant = await repo.getVariantById(question.variant_id);
    const bank = variant ? await repo.getBank(variant.bank_id) : null;

    await repo.updateBankQuestion(question.id, { flagged_at: new Date(now()).toISOString(), flagged_by: flaggedBy ?? null, flag_reason: why });
    await audit.record({
      correlationId, actorType: 'developer', actorId: flaggedBy ?? null, companyId: bank?.company_id ?? null, subjectType: 'question', subjectId: question.id,
      action: 'question_flagged', details: { bank_id: bank?.id ?? null, variant_no: variant?.variant_no ?? null, skill_id: question.skill_id, reason: why },
    });
    return { questionId: question.id, flagged: true };
  }

  // ─── Regenerar ─────────────────────────────────────────────────────────────────────────────────
  /**
   * Genera de nuevo el banco de un cargo. Si el banco está activo se retira primero (con motivo); si ya había fallado
   * basta con pedirlo otra vez. Los exámenes ya entregados no se tocan.
   */
  async function regenerateBank({ bankId, requestedBy, reason, correlationId = randomUUID() }) {
    const bank = await repo.getBank(bankId);
    if (!bank) throw fail(404, 'BANK_NOT_FOUND', 'No encontramos ese banco.');
    if (bank.status === 'retired') throw fail(409, 'BANK_ALREADY_RETIRED', 'Ese banco ya estaba retirado; genera uno nuevo desde la tabla de cargos.');

    if (bank.status !== 'failed') await bankService.retireBank({ bankId: bank.id, retiredBy: requestedBy, reason, correlationId });

    const result = await bankService.requestBankGeneration({ companyId: bank.company_id, positionKeys: [bank.position_key], requestedBy, requestedVia: 'retry', correlationId });
    return { correlationId, ...result.results[0] };
  }

  // ─── Registro de eventos ───────────────────────────────────────────────────────────────────────
  async function listEvents({ companyId = null, action = null, since = null, limit = DEFAULT_EVENT_LIMIT } = {}) {
    if (action && !AUDIT_ACTIONS.includes(action)) throw fail(400, 'INVALID_ACTION', 'Esa acción no existe en el registro.');
    if (since && Number.isNaN(Date.parse(since))) throw fail(400, 'INVALID_DATE', 'La fecha no es válida.');
    const size = Math.min(MAX_EVENT_LIMIT, Math.max(1, Number.parseInt(limit, 10) || DEFAULT_EVENT_LIMIT));
    const rows = await repo.listEvents({ companyId, action, since: since ? new Date(since).toISOString() : null, limit: size });
    const names = await namesOf(rows.map((row) => row.actor_id));
    return rows.map((row) => toEvent(row, names));
  }

  return { overview, getBankDetail, listQueue, flagQuestion, regenerateBank, getAutoPublish, setAutoPublish, listEvents };
}
