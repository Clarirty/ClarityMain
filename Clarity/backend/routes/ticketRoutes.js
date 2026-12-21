import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';
import { resolveLmsIdentity } from '../services/identityService.js';
import { notifyingWriteLimiter, ticketReplyLimiter } from '../middleware/rateLimits.js';
import { requireAdmin, requireClarityAdmin } from '../middleware/requireAdmin.js';
import { validateBody } from '../middleware/validateBody.js';
import { createTicketService } from '../services/ticketService.js';
import { createTicketSchema, ticketActivitySchema, ticketStatusSchema } from '../validations/ticket.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';
import { paginate } from '../utils/pagination.js';

const router = safeRouter();
const tickets = createTicketService();

router.use(async (req, res, next) => {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || actor.accountStatus !== 'active') return res.status(403).json({ error: 'Necesitas una cuenta activa para usar soporte.' });
    req.ticketActor = actor;
    next();
  } catch (error) { next(error); }
});

const idSchema = z.string().uuid();
router.param('id', (req, res, next, id) => (idSchema.safeParse(id).success ? next() : res.status(400).json({ error: 'Identificador de ticket inválido.' })));

const handle = routeHandler((res, error) => sendStatusError(res, error, { label: 'tickets', fallback: 'No pudimos completar la operación con el ticket.' }));

router.get('/', handle(async (req, res) => paginate(req, res, await tickets.list(req.ticketActor, { status: req.query.status }))));
router.get('/:id', handle(req => tickets.get(req.ticketActor, req.params.id)));
router.post('/', notifyingWriteLimiter, validateBody(createTicketSchema), handle(async (req, res) => { res.status(201); return tickets.create(req.ticketActor, req.body || {}); }));
router.post('/:id/activity', ticketReplyLimiter, validateBody(ticketActivitySchema), handle(async (req, res) => { res.status(201); return tickets.addActivity(req.ticketActor, req.params.id, req.body || {}); }));
router.patch('/:id/status', ticketReplyLimiter, validateBody(ticketStatusSchema), handle(req => tickets.setStatus(req.ticketActor, req.params.id, req.body?.status)));
// Borrar un ticket destruye datos: solo el rol `admin` del equipo de Clarity (un `member` no).
router.delete('/:id', requireAdmin, requireClarityAdmin, handle(req => tickets.remove(req.ticketActor, req.params.id)));

export default router;
