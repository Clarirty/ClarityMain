import { createHash, randomUUID } from 'node:crypto';

import { DiagnosticGenerationError, PROMPT_VERSION, QUESTIONS_PER_SKILL, generateExamQuestions } from '../../gemini/diagnosticExamGenerator.js';
import { executeGeminiPrompt } from '../../gemini/geminiClient.js';
import { DEFAULT_QUOTA_PAUSE_SECONDS, DEPENDENCY_WAIT_SECONDS, JOB_ERRORS, LEASE_SECONDS, backoffSeconds, orderIndexFor, variantAngle } from './jobPolicy.js';

/**
 * Procesa los trabajos de la cola: genera cada variante de un banco con Gemini. Ver DISENO_EXAMENES_AUTOMATICOS.md, sección 6.
 *
 * Garantías:
 * - Lo que sale bien se guarda al momento (por competencia): un reintento pide solo lo que falta.
 * - Si Gemini se queda sin cuota, se pausa TODA la cola hasta que se renueve (no hay reintentos en ráfaga) y el trabajo
 *   no gasta intentos.
 * - Un trabajo nunca se pierde: si el proceso cae, el arrendamiento vence y otro lo retoma.
 * - Cada llamada a Gemini y cada paso importante deja huella (tabla de llamadas y de eventos), sin textos ni datos personales.
 * - `processJob` nunca lanza: cualquier fallo inesperado deja el trabajo en reintento o fallido, con su código.
 */
const PROVIDER = 'gemini';
const TRACE_ATTEMPTS = 3;
const QUOTA_JITTER_SECONDS = 30;
const MAX_ERROR_SLEEP_MS = 60000;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const OUTCOMES = new Set(['ok', 'quota', 'timeout', 'invalid', 'unavailable', 'not_configured']);

/**
 * @param {{
 *   repo: object, audit: { record: Function },
 *   resolveSkillIds: (positionName: string) => Promise<string[]>,
 *   getSkills: (ids: string[]) => Promise<object[]>,
 *   generate?: Function, executePrompt?: Function,
 *   now?: () => number, random?: () => number,
 *   onBankReady?: (bank: object) => Promise<void>,   // se llama cuando un banco queda listo (para entregar el examen a quien esperaba)
 * }} deps
 */
export function createGenerationProcessor({ repo, audit, resolveSkillIds, getSkills, generate = generateExamQuestions, executePrompt = executeGeminiPrompt, now = Date.now, random = Math.random, onBankReady = async () => {} }) {
  const iso = (ms = now()) => new Date(ms).toISOString();

  /** Escribe una huella (evento o llamada). Si falla 3 veces no frena el trabajo, pero se marca como incompleta. */
  async function persistTrace(state, step) {
    let lastError;
    for (let attempt = 0; attempt < TRACE_ATTEMPTS; attempt += 1) {
      try { await step(); return; } catch (error) { lastError = error; }
    }
    state.traceIncomplete = true;
    console.error(`[bank-worker] No se pudo registrar la huella del trabajo ${state.job.id}:`, lastError);
  }

  const emit = (state, action, details = {}, subject = {}) => persistTrace(state, () => audit.record({
    correlationId: state.job.correlation_id, actorType: 'system', companyId: state.bank?.company_id ?? state.job.company_id ?? null,
    subjectType: subject.type ?? 'job', subjectId: subject.id ?? state.job.id, action, details,
  }));

  const releaseLock = { locked_by: null, locked_until: null };

  async function finishJob(state, status, extra = {}) {
    const patch = { status, finished_at: iso(), ...releaseLock, ...extra };
    if (state.traceIncomplete && !patch.error_detail) patch.error_detail = 'trace_incomplete';
    await repo.updateJob(state.job.id, patch);
    return status;
  }

  async function scheduleLater(state, status, untilMs, extra = {}) {
    await repo.updateJob(state.job.id, { status, next_attempt_at: iso(untilMs), ...releaseLock, ...extra });
    return status;
  }

  async function cancelJob(state, reason) {
    await finishJob(state, 'cancelled', { error_code: reason });
    await emit(state, 'job_cancelled', { reason });
    return 'cancelled';
  }

  /** Falla definitiva: el trabajo, su variante y su banco quedan fallidos y lo pendiente del banco se cancela. */
  async function failPermanently(state, code, detail = null) {
    const { job, bank } = state;
    await finishJob(state, 'failed', { error_code: code, error_detail: detail ? String(detail).slice(0, 200) : null });
    await emit(state, 'job_failed', { error_code: code, attempts: job.attempts });
    if (bank && bank.status !== 'retired') {
      const variant = await repo.getVariant(bank.id, job.variant_no);
      if (variant && variant.status !== 'ready') {
        await repo.updateVariant(variant.id, { status: 'failed' });
        await emit(state, 'variant_failed', { variant_no: job.variant_no, error_code: code }, { type: 'variant', id: variant.id });
      }
      const cancelled = await repo.cancelPendingJobsForBank(bank.id);
      await repo.updateBank(bank.id, { status: 'failed' });
      await emit(state, 'bank_failed', { error_code: code, jobs_cancelled: cancelled }, { type: 'bank', id: bank.id });
    }
    return 'failed';
  }

  /** Falla pasajera: se reintenta con espera creciente, o es definitiva al agotar los intentos. */
  async function retryOrFail(state, code, detail) {
    const attempts = state.job.attempts + 1;
    if (attempts >= state.job.max_attempts) {
      state.job = { ...state.job, attempts };
      await repo.updateJob(state.job.id, { attempts });
      return failPermanently(state, code, detail);
    }
    const wait = backoffSeconds(attempts, random);
    await scheduleLater(state, 'retrying', now() + wait * 1000, { attempts, error_code: code, error_detail: detail ? String(detail).slice(0, 200) : null });
    await emit(state, 'job_retried', { attempt: attempts, wait_seconds: wait, error_code: code });
    return 'retrying';
  }

  async function waitForQuota(state, untilMs) {
    const until = untilMs + Math.round(random() * QUOTA_JITTER_SECONDS * 1000);
    return scheduleLater(state, 'waiting_quota', until, { error_code: null });
  }

  // ─── Pasos de la generación ─────────────────────────────────────────────────────────────────────

  /** Pausa compartida por cuota: vigente → hay que esperar; vencida → se limpia y se deja constancia. */
  async function checkQuota(state) {
    const pausedUntil = await repo.getQuotaPause(PROVIDER);
    if (!pausedUntil) return null;
    const untilMs = Date.parse(pausedUntil);
    if (untilMs > now()) return untilMs;
    await repo.setQuotaPause(PROVIDER, null, null);
    await emit(state, 'quota_pause_ended', {}, { type: 'company', id: state.job.company_id ?? 'global' });
    return null;
  }

  async function skillsFor(bank) {
    let ids = bank.skill_ids;
    if (!ids?.length) {
      const resolved = await resolveSkillIds(bank.position_name);
      if (!resolved.length) return [];
      await repo.setBankSkillsIfEmpty(bank.id, resolved);
      ids = (await repo.getBank(bank.id)).skill_ids; // si otro trabajo se adelantó, vale lo suyo
    }
    return getSkills(ids);
  }

  /**
   * Lo que la nueva variante debe evitar, por competencia: se le da un enfoque distinto y las facetas ya usadas, y el texto de las
   * preguntas anteriores solo se usa para comprobar después que no se repitan (no se le muestra: las copiaría).
   */
  async function previousQuestions(bank, variantNo) {
    if (variantNo <= 1) return {};
    const earlier = (await repo.listVariants(bank.id)).filter((variant) => variant.variant_no < variantNo);
    const rows = await repo.listBankQuestions(earlier.map((variant) => variant.id));
    const history = {};
    for (const row of rows) {
      const entry = (history[row.skill_id] ??= { angle: variantAngle(variantNo), previousFacets: [], checkAgainst: [] });
      if (row.facet && !entry.previousFacets.includes(row.facet)) entry.previousFacets.push(row.facet);
      entry.checkAgainst.push(row.question_text);
    }
    return history;
  }

  const toRows = (variantId, skills, questions) => {
    const perSkill = new Map();
    return questions.map((question) => {
      const position = skills.findIndex((skill) => skill.id === question.skill_id);
      const number = perSkill.get(question.skill_id) ?? 0;
      perSkill.set(question.skill_id, number + 1);
      return {
        variant_id: variantId, skill_id: question.skill_id, order_index: orderIndexFor(position, number),
        question_text: question.question, options: question.options, correct_index: question.correct_index,
        rationale: question.rationale ?? null, facet: question.facet ?? null, difficulty: question.difficulty ?? null,
        // Lo que los controles de calidad no pudieron corregir en el último intento queda marcado para revisión.
        ...(question.quality_flag ? { flagged_at: iso(), flag_reason: String(question.quality_flag).slice(0, 300) } : {}),
      };
    });
  };

  /** Una fila por llamada a Gemini y su evento, con lo que pasó en cada intento (sin textos). */
  async function recordAttempts(state, attempts, contextHash) {
    for (const info of attempts) {
      const outcome = OUTCOMES.has(info.outcome) ? info.outcome : 'unavailable';
      const rejected = Object.fromEntries(info.requested.filter((id) => !info.accepted.includes(id) && info.reasons[id]).map((id) => [id, info.reasons[id]]));
      await persistTrace(state, () => repo.insertRun({
        job_id: state.job.id, model: info.call?.model ?? null, prompt_version: info.promptVersion ?? PROMPT_VERSION, context_hash: contextHash ?? null,
        prompt_sha256: sha256(info.prompt), skills_requested: info.requested, skills_accepted: info.accepted, outcome,
        reject_reasons: Object.keys(rejected).length ? rejected : null, duration_ms: info.call?.durationMs ?? null, retry_after_seconds: info.call?.retryAfterSeconds ?? null,
      }));
      await emit(state, 'gemini_call', { attempt: info.attempt, purpose: info.purpose ?? 'generate', outcome, model: info.call?.model ?? null, duration_ms: info.call?.durationMs ?? null, requested: info.requested.length, accepted: info.accepted.length });
    }
  }

  /** Genera lo que falta de la variante. Devuelve las preguntas nuevas o lanza (con lo parcial en `error.partial`). */
  async function generateMissing({ state, bank, variant, pending, snapshot }) {
    const attempts = [];
    let lastCall = null;
    const traced = async (prompt, options) => {
      const meta = {};
      const startedAt = now();
      try {
        const text = await executePrompt(prompt, { ...options, meta });
        lastCall = { model: meta.model ?? null, durationMs: now() - startedAt };
        return text;
      } catch (error) {
        lastCall = { model: null, durationMs: now() - startedAt, retryAfterSeconds: error.retryAfterSeconds ?? null };
        throw error;
      }
    };
    const onAttempt = (info) => { attempts.push({ ...info, call: lastCall }); };

    try {
      return await generate(
        { jobTitle: bank.position_name, skills: pending, history: await previousQuestions(bank, variant.variant_no), company: snapshot?.brief ?? null },
        { executePrompt: traced, onAttempt, verify: true },
      );
    } finally {
      await recordAttempts(state, attempts, snapshot?.context_hash);
    }
  }

  async function completeVariant(state, bank, variant) {
    await repo.updateVariant(variant.id, { status: 'ready', ready_at: iso() });
    await emit(state, 'variant_ready', { variant_no: variant.variant_no }, { type: 'variant', id: variant.id });
    const ready = (await repo.listVariants(bank.id)).filter((item) => item.status === 'ready').length;
    if (ready >= bank.variants_expected) {
      await repo.updateBank(bank.id, { status: 'ready', ready_at: iso() });
      await emit(state, 'bank_ready', { variants: ready }, { type: 'bank', id: bank.id });
      // Entregar el examen a quien esperaba nunca debe tumbar la generación: el banco ya quedó listo y se reintenta al abrir su examen.
      try { await onBankReady(bank); } catch (error) { console.error('[bank-worker] No se pudo entregar el examen al quedar listo el banco:', error); }
    }
  }

  async function run(state) {
    const { job } = state;
    const bank = await repo.getBank(job.bank_id);
    state.bank = bank;
    if (!bank || bank.status === 'retired') return cancelJob(state, JOB_ERRORS.BANK_RETIRED);
    if (bank.status === 'failed') return cancelJob(state, JOB_ERRORS.DEPENDENCY_FAILED);
    await emit(state, 'job_started', { attempt: job.attempts, variant_no: job.variant_no });
    if (job.attempts >= job.max_attempts) return failPermanently(state, JOB_ERRORS.MAX_ATTEMPTS);

    const pausedUntil = await checkQuota(state);
    if (pausedUntil) return waitForQuota(state, pausedUntil);

    // La variante 2 espera a la 1 para no repetir sus preguntas.
    if (job.variant_no > 1) {
      const previous = await repo.getVariant(bank.id, job.variant_no - 1);
      if (previous?.status === 'failed') return failPermanently(state, JOB_ERRORS.DEPENDENCY_FAILED);
      if (!previous || previous.status !== 'ready') return scheduleLater(state, 'retrying', now() + DEPENDENCY_WAIT_SECONDS * 1000);
    }

    let variant = await repo.ensureVariant(bank.id, job.variant_no);
    if (variant.status === 'ready') return finishJob(state, 'succeeded'); // ya estaba hecha (reintento o doble trabajo)
    if (variant.status === 'failed') variant = await repo.updateVariant(variant.id, { status: 'generating' });

    const skills = await skillsFor(bank);
    if (!skills.length) return retryOrFail(state, 'no_skills', 'El cargo no tiene competencias');

    const saved = await repo.listBankQuestions([variant.id]);
    const counts = new Map();
    for (const row of saved) counts.set(row.skill_id, (counts.get(row.skill_id) ?? 0) + 1);
    const pending = skills.filter((skill) => (counts.get(skill.id) ?? 0) < QUESTIONS_PER_SKILL);
    const snapshot = bank.context_snapshot_id ? await repo.getSnapshot(bank.context_snapshot_id) : null;

    if (pending.length) {
      try {
        const questions = await generateMissing({ state, bank, variant, pending, snapshot });
        await repo.insertBankQuestions(toRows(variant.id, skills, questions));
      } catch (error) {
        if (!(error instanceof DiagnosticGenerationError)) throw error;
        // Lo que sí salió se conserva: el reintento pide solo lo que falta.
        await repo.insertBankQuestions(toRows(variant.id, skills, error.partial));
        if (error.quotaExhausted) {
          const seconds = error.retryAfterSeconds ?? DEFAULT_QUOTA_PAUSE_SECONDS;
          const untilMs = now() + seconds * 1000;
          await repo.setQuotaPause(PROVIDER, iso(untilMs), 'quota');
          await emit(state, 'quota_pause_started', { retry_after_seconds: seconds }, { type: 'company', id: job.company_id ?? 'global' });
          return waitForQuota(state, untilMs);
        }
        return retryOrFail(state, JOB_ERRORS.GENERATION_FAILED, `faltaron: ${error.failedSkills.map((failed) => failed.skill_id).join(', ')}`);
      }
    }

    // Si mientras tanto retiraron el banco, lo generado se descarta y no se marca nada como listo.
    const current = await repo.getBank(bank.id);
    if (!current || current.status === 'retired') return cancelJob(state, JOB_ERRORS.BANK_RETIRED);

    await completeVariant(state, current, variant);
    await finishJob(state, 'succeeded');
    await emit(state, 'job_succeeded', { variant_no: job.variant_no, attempts: job.attempts });
    if (state.traceIncomplete) await repo.updateJob(job.id, { error_detail: 'trace_incomplete' });
    return 'succeeded';
  }

  /** Procesa un trabajo ya tomado. Nunca lanza. */
  async function processJob(job) {
    const state = { job, bank: null, traceIncomplete: false };
    try {
      if (job.kind !== 'bank_variant') return await failPermanently(state, 'unsupported_kind');
      return await run(state);
    } catch (error) {
      console.error(`[bank-worker] Fallo inesperado en el trabajo ${job.id}:`, error);
      try {
        return await retryOrFail(state, JOB_ERRORS.UNEXPECTED, error?.message ?? 'error');
      } catch (secondary) {
        // Ni siquiera se pudo anotar: el arrendamiento vencerá y otro proceso lo recuperará.
        console.error(`[bank-worker] No se pudo registrar el fallo del trabajo ${job.id}:`, secondary);
        return 'lost';
      }
    }
  }

  /** Toma un trabajo y lo procesa. Devuelve su resultado, o null si la cola estaba vacía. */
  async function runOnce(workerId) {
    const job = await repo.claimJob(workerId, LEASE_SECONDS);
    return job ? processJob(job) : null;
  }

  return { runOnce, processJob };
}

/**
 * Bucle del proceso: mientras esté encendido, toma trabajos de la cola (con `concurrency` trabajadores) y duerme `pollMs`
 * cuando no hay nada. `stop()` espera a que termine lo que está en curso.
 */
export function createWorkerLoop({ processor, concurrency = 1, pollMs = 5000, workerPrefix = `w-${randomUUID().slice(0, 8)}`, onError = (error) => console.error('[bank-worker]', error) }) {
  let running = false;
  let loops = [];
  const sleepers = new Set();

  const sleep = (ms) => new Promise((resolve) => {
    const timer = setTimeout(() => { sleepers.delete(wake); resolve(); }, ms);
    const wake = () => { clearTimeout(timer); sleepers.delete(wake); resolve(); };
    sleepers.add(wake);
  });

  // Si la cola falla (base caída, migración sin aplicar), se espacian los intentos y se avisa solo la 1.ª vez y cada 10.ª.
  async function loop(index) {
    const workerId = `${workerPrefix}-${index}`;
    let errorStreak = 0;
    while (running) {
      let worked = null;
      let failed = false;
      try {
        worked = await processor.runOnce(workerId);
        errorStreak = 0;
      } catch (error) {
        failed = true;
        errorStreak += 1;
        if (errorStreak === 1 || errorStreak % 10 === 0) onError(error);
      }
      if (!running) break;
      if (failed) await sleep(Math.min(pollMs * 2 ** Math.min(errorStreak, 6), MAX_ERROR_SLEEP_MS));
      else if (!worked) await sleep(pollMs);
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      loops = Array.from({ length: concurrency }, (_, index) => loop(index));
    },
    async stop() {
      running = false;
      [...sleepers].forEach((wake) => wake());
      await Promise.all(loops);
      loops = [];
    },
    get running() { return running; },
  };
}
