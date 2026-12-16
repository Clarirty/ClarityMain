import { createAuditRecorder } from './auditEvents.js';
import { createSupabaseBankRepository } from './bankRepository.js';
import { createGenerationProcessor, createWorkerLoop } from './generationWorker.js';
import { createSupabaseDiagnosticRepository } from '../diagnosticRepository.js';
import { getSkillsForJobTitle } from '../../laboratoryService.js';
import { getAssignmentService } from '../assignment/index.js';

/**
 * Enciende el proceso que genera los bancos de preguntas en segundo plano.
 *
 * Variables de entorno (todas opcionales):
 * - DIAGNOSTIC_WORKER_ENABLED     "false" lo apaga (por ejemplo en una instancia que solo atiende peticiones). Por defecto, encendido.
 * - DIAGNOSTIC_WORKER_CONCURRENCY trabajos en paralelo, de 1 a 3. Por defecto 1: el plan gratuito de Gemini no da para más.
 * - DIAGNOSTIC_WORKER_POLL_MS     cada cuánto mira la cola si está vacía, mínimo 1000. Por defecto 5000.
 *
 * Varias instancias a la vez son seguras: la cola reparte los trabajos sin duplicarlos.
 */
const intFromEnv = (value, fallback, { min, max }) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};

export function readWorkerConfig(env = process.env) {
  return {
    enabled: String(env.DIAGNOSTIC_WORKER_ENABLED ?? 'true').toLowerCase() !== 'false',
    concurrency: intFromEnv(env.DIAGNOSTIC_WORKER_CONCURRENCY, 1, { min: 1, max: 3 }),
    pollMs: intFromEnv(env.DIAGNOSTIC_WORKER_POLL_MS, 5000, { min: 1000, max: 600000 }),
  };
}

/** Devuelve `{ stop }`; `stop()` espera a que termine el trabajo en curso. Si está apagado, `stop` no hace nada. */
export function startBankWorker({ env = process.env, log = console } = {}) {
  const config = readWorkerConfig(env);
  if (!config.enabled) {
    log.log('[bank-worker] Apagado (DIAGNOSTIC_WORKER_ENABLED=false).');
    return { stop: async () => {} };
  }

  const repo = createSupabaseBankRepository();
  const diagnosticRepo = createSupabaseDiagnosticRepository();
  const processor = createGenerationProcessor({
    repo,
    audit: createAuditRecorder(repo),
    resolveSkillIds: async (positionName) => (await getSkillsForJobTitle(positionName)).skills.map((skill) => skill.id),
    getSkills: (ids) => diagnosticRepo.getSkills(ids),
    onBankReady: (bank) => getAssignmentService().assignWaiting({ companyId: bank.company_id, positionKey: bank.position_key }),
  });
  const loop = createWorkerLoop({ processor, concurrency: config.concurrency, pollMs: config.pollMs, onError: (error) => log.error('[bank-worker]', error) });
  loop.start();
  log.log(`[bank-worker] Encendido (${config.concurrency} en paralelo, revisa la cola cada ${config.pollMs} ms).`);
  return { stop: () => loop.stop() };
}
