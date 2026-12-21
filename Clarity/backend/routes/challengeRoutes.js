import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';
import { challengeActionLimiter } from '../middleware/rateLimits.js';
import { requireCourseManager } from '../middleware/requireCourseManager.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { matchesLearningScope } from '../services/learningPolicy.js';
import { createChallengeService } from '../services/challenges/challengeService.js';
import { statusError } from '../utils/httpErrors.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

const challenges = createChallengeService();
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const answerSchema = z.object({ step: z.number().int().min(0).max(50), option: z.string().regex(/^[a-z0-9]{1,12}$/) });

const handle = routeHandler((res, cause) => sendStatusError(res, cause, { label: 'challenges', fallback: 'No pudimos cargar el desafío. Intenta de nuevo.' }));
const checkId = (req, res, next, id) => (SLUG.test(id) && id.length <= 80 ? next() : res.status(404).json({ error: 'Este desafío no existe.' }));

/** Lo que hace cada persona en sus desafíos (/api/challenges). */
/** Solo cuentas activas con organización: deja la persona en `req.learner`. También la usa la racha. */
export async function requireLearner(req, res, next) {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || !actor.company_id || actor.accountStatus !== 'active') return res.status(403).json({ error: 'Necesitas una cuenta activa vinculada a una organización.' });
    req.learner = actor;
    next();
  } catch (error) { next(error); }
}

export const learnerRouter = safeRouter();
learnerRouter.use(requireLearner);
learnerRouter.param('id', checkId);

const scoped = (req, message) => {
  if (!matchesLearningScope(req.learner, req.body)) throw statusError(401, 'SESSION_SCOPE_CHANGED', message);
};

learnerRouter.get('/', handle(async (req, res) => res.json(await challenges.list(req.learner))));
learnerRouter.get('/:id', handle(async (req, res) => res.json(await challenges.read(req.learner, req.params.id))));
learnerRouter.post('/:id/answer', challengeActionLimiter, handle(async (req, res) => {
  scoped(req, 'Tu cuenta u organización cambió. Recarga la página antes de responder.');
  const parsed = answerSchema.safeParse({ step: req.body.step, option: req.body.option });
  if (!parsed.success) throw statusError(400, 'INVALID_CHALLENGE_ANSWER', 'Elige una de las respuestas disponibles.');
  res.json(await challenges.answer(req.learner, req.params.id, parsed.data));
}));
learnerRouter.post('/:id/restart', challengeActionLimiter, handle(async (req, res) => {
  scoped(req, 'Tu cuenta u organización cambió. Recarga la página antes de continuar.');
  res.json(await challenges.restart(req.learner, req.params.id));
}));

/** Gestión de desafíos, solo para el equipo de Clarity (/api/challenge-admin). */
export const adminRouter = safeRouter();
adminRouter.use(requireCourseManager);
adminRouter.use((req, res, next) => (req.courseActor.role === 'Developer' ? next() : res.status(403).json({ error: 'Esta acción es del equipo de Clarity.' })));
adminRouter.param('id', checkId);

adminRouter.get('/', handle(async (req, res) => res.json(await challenges.manageList())));
adminRouter.put('/:id/publication', handle(async (req, res) => {
  const parsed = z.object({ status: z.enum(['published', 'retired']) }).safeParse(req.body);
  if (!parsed.success) throw statusError(400, 'INVALID_PUBLICATION', 'Indica si quieres publicar o retirar el desafío.');
  res.json(await challenges.setPublication(req.courseActor, req.params.id, parsed.data.status));
}));
adminRouter.post('/:id/preview', handle(async (req, res) => {
  const parsed = z.object({ answers: z.array(answerSchema).max(50) }).safeParse(req.body);
  if (!parsed.success) throw statusError(400, 'INVALID_CHALLENGE_ANSWER', 'Las respuestas de la vista previa no son válidas.');
  res.json(challenges.preview(req.params.id, parsed.data.answers));
}));
