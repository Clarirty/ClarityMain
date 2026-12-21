import { safeRouter } from '../utils/asyncRoute.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { createLearningInsightsService } from '../services/learningInsightsService.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';
import { uuidSchema } from '../validations/ids.js';
import { statusError } from '../utils/httpErrors.js';

const router = safeRouter();
const insights = createLearningInsightsService();

router.use(async (req, res, next) => {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || actor.accountStatus !== 'active') return res.status(403).json({ error: 'Necesitas una cuenta activa para consultar este panel.' });
    req.insightActor = actor;
    next();
  } catch (error) { next(error); }
});

const handle = routeHandler((res, error) => sendStatusError(res, error, { label: 'learning-insights', fallback: 'No pudimos cargar los datos reales del panel.' }));

router.get('/employee', handle(req => insights.employee(req.insightActor)));
router.get('/performance', handle(req => insights.performance(req.insightActor)));
router.get('/company-report', handle(req => {
  const text = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : undefined);
  const group = text(req.query.group);
  if (group && !uuidSchema.safeParse(group).success) throw statusError(400, 'INVALID_GROUP', 'Ese grupo no es válido.');
  return insights.companyReport(req.insightActor, { person: text(req.query.person), cargo: text(req.query.cargo), area: text(req.query.area), group });
}));
// Antes y después de una persona: actividad (cursos y desafíos) y si se refleja en sus diagnósticos.
router.get('/people/:id/journey', handle(req => {
  if (!uuidSchema.safeParse(req.params.id).success) throw statusError(400, 'INVALID_PERSON', 'Esa persona no es válida.');
  return insights.personJourney(req.insightActor, req.params.id);
}));
router.get('/company', handle(req => insights.company(req.insightActor)));

export default router;
