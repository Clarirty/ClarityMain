import { safeRouter } from '../utils/asyncRoute.js';
import { createStreakService } from '../services/streakService.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';
import { statusError } from '../utils/httpErrors.js';
import { uuidSchema } from '../validations/ids.js';
import { requireLearner } from './challengeRoutes.js';

const streaks = createStreakService();
const handle = routeHandler((res, cause) => sendStatusError(res, cause, { label: 'streak', fallback: 'No pudimos cargar la racha.' }));

/**
 * La racha de práctica (/api/streak): la de la persona y, para la administración de su empresa, la del equipo
 * (/team) y el calendario de cada persona (/team/:id). El servicio comprueba el rol y la empresa.
 */
const router = safeRouter();
router.use(requireLearner);
router.get('/', handle(async (req, res) => res.json(await streaks.read(req.learner))));
router.get('/team', handle(async (req, res) => res.json(await streaks.team(req.learner))));
router.get('/team/:id', handle(async (req, res) => {
  if (!uuidSchema.safeParse(req.params.id).success) throw statusError(400, 'INVALID_PERSON', 'Esa persona no es válida.');
  res.json(await streaks.member(req.learner, req.params.id));
}));

export default router;
