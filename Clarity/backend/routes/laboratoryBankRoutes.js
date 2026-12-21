import { safeRouter } from '../utils/asyncRoute.js';
import { getBankServices } from '../services/diagnostic/banks/index.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { diagnosticError, sendDiagnosticError } from '../services/diagnostic/diagnosticErrors.js';
import { validateBody } from '../middleware/validateBody.js';
import { bankGenerationLimiter } from '../middleware/rateLimits.js';
import { uuidSchema } from '../validations/ids.js';
import { autoPublishSchema, generateBanksSchema, optionalReasonSchema, reasonSchema } from '../validations/laboratoryBanks.js';
import { routeHandler } from '../utils/routeHandler.js';

/**
 * Bancos de preguntas por empresa y cargo (pestaña "Por cargo" del Laboratorio). Solo el equipo de Clarity: el router
 * se monta dentro de /api/laboratory, que va detrás de `requireAdmin`. Quién hace cada cosa sale de la sesión, nunca del body.
 * Ver DISENO_EXAMENES_AUTOMATICOS.md, secciones 5.2 y 7.
 */
const router = safeRouter();
const handle = routeHandler((res, error) => sendDiagnosticError(res, error, 'laboratory-banks'));

const idParam = (code, message) => (req) => {
  if (!uuidSchema.safeParse(req.params.id).success) throw diagnosticError(400, code, message);
  return req.params.id;
};
const bankId = idParam('INVALID_BANK_ID', 'Identificador de banco inválido.');
const questionId = idParam('INVALID_QUESTION_ID', 'Identificador de pregunta inválido.');
const companyId = (req) => {
  if (!uuidSchema.safeParse(req.params.companyId).success) throw diagnosticError(400, 'INVALID_COMPANY_ID', 'Identificador de empresa inválido.');
  return req.params.companyId;
};
const actorId = async (req) => (await resolveLmsIdentity(req.auth))?.id ?? null;
const queryText = (value) => (typeof value === 'string' && value.length <= 64 ? value : undefined);

// ─── Por empresa ─────────────────────────────────────────────────────────────────────────────────
router.get('/companies/:companyId/overview', handle(async (req) => getBankServices().adminService.overview(companyId(req))));

router.post('/companies/:companyId/generate', bankGenerationLimiter, validateBody(generateBanksSchema), handle(async (req) => {
  const id = companyId(req);
  return getBankServices().bankService.requestBankGeneration({ companyId: id, positionKeys: req.body.positionKeys ?? null, requestedBy: await actorId(req), requestedVia: 'bulk_button' });
}));

router.get('/companies/:companyId/queue', handle(async (req) => getBankServices().adminService.listQueue({ companyId: companyId(req) })));

router.get('/companies/:companyId/events', handle(async (req) => ({
  events: await getBankServices().adminService.listEvents({
    companyId: companyId(req), action: queryText(req.query.action), since: queryText(req.query.since), limit: queryText(req.query.limit),
  }),
})));

router.put('/companies/:companyId/auto-publish', validateBody(autoPublishSchema), handle(async (req) => {
  const id = companyId(req);
  return getBankServices().adminService.setAutoPublish({ companyId: id, enabled: req.body.enabled, reason: req.body.reason, actorId: await actorId(req) });
}));

// ─── Por banco y por pregunta ────────────────────────────────────────────────────────────────────
router.post('/questions/:id/flag', validateBody(reasonSchema), handle(async (req) => {
  const id = questionId(req);
  return getBankServices().adminService.flagQuestion({ questionId: id, flaggedBy: await actorId(req), reason: req.body.reason });
}));

router.get('/:id', handle(async (req) => getBankServices().adminService.getBankDetail(bankId(req))));

router.post('/:id/retire', validateBody(reasonSchema), handle(async (req) => {
  const id = bankId(req);
  return getBankServices().bankService.retireBank({ bankId: id, retiredBy: await actorId(req), reason: req.body.reason });
}));

router.post('/:id/regenerate', bankGenerationLimiter, validateBody(optionalReasonSchema), handle(async (req) => {
  const id = bankId(req);
  return getBankServices().adminService.regenerateBank({ bankId: id, requestedBy: await actorId(req), reason: req.body.reason });
}));

export default router;
