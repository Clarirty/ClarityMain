import { safeRouter } from '../utils/asyncRoute.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { createCompanyProfileService } from '../services/companyProfileService.js';
import { createCourseAssignmentService } from '../services/courseAssignmentService.js';
import { createCompanyAssignmentService } from '../services/companyAssignmentService.js';
import { createCompanyGroupService } from '../services/companyGroupService.js';
import { z } from 'zod';
import { validateBody } from '../middleware/validateBody.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

const router = safeRouter();
const profile = createCompanyProfileService();
const courseAssignments = createCourseAssignmentService();
const assignments = createCompanyAssignmentService();
const groups = createCompanyGroupService();

router.use(async (req, res, next) => {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || actor.role !== 'Admin' || !actor.company_id) return res.status(403).json({ error: 'Este perfil pertenece al administrador de la empresa.' });
    req.companyActor = actor;
    next();
  } catch (error) { next(error); }
});

const handle = routeHandler((res, error) => sendStatusError(res, error, { label: 'company-profile', fallback: 'No pudimos completar la operación.' }));

router.get('/', handle(req => profile.profile(req.companyActor)));
router.get('/team', handle(req => profile.team(req.companyActor)));
router.get('/positions', handle(req => profile.positions(req.companyActor)));
// Personas y grupos entre los que el admin elige a quién compartir un curso no listado.
router.get('/assignments/options', handle(req => assignments.options(req.companyActor)));
// Grupos de personas de la empresa.
const groupBody = validateBody(z.object({
  name: z.string().trim().min(1).max(60),
  userIds: z.array(z.string().uuid()).max(1000).default([]),
}));
const groupId = z.string().uuid();
const validGroupId = id => { if (!groupId.safeParse(id).success) throw Object.assign(new Error('Ese grupo ya no existe.'), { status: 404, code: 'GROUP_NOT_FOUND' }); return id; };
router.get('/groups', handle(req => groups.list(req.companyActor)));
router.post('/groups', groupBody, handle(req => groups.create(req.companyActor, req.body)));
router.put('/groups/:id', groupBody, handle(req => groups.update(req.companyActor, validGroupId(req.params.id), req.body)));
router.delete('/groups/:id', handle(req => groups.remove(req.companyActor, validGroupId(req.params.id))));
router.get('/laboratory', handle(req => profile.laboratory(req.companyActor)));
const validId = (id, message) => { if (!groupId.safeParse(id).success) throw Object.assign(new Error(message), { status: 404, code: 'NOT_FOUND' }); return id; };
router.get('/laboratory/targets/:userId/context', handle(req => profile.laboratoryTarget(req.companyActor, validId(req.params.userId, 'No encontramos a esta persona en tu empresa.'))));
router.get('/laboratory/versions/:id', handle(req => profile.laboratoryVersion(req.companyActor, validId(req.params.id, 'No encontramos esa versión.'))));
router.get('/laboratory/versions/:id/report', handle(async (req, res) => {
  const { filename, pdf } = await profile.laboratoryReport(req.companyActor, validId(req.params.id, 'No encontramos esa versión.'));
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(pdf);
}));
// Asignar un curso a personas de la empresa (obligatorio, con fecha límite). No cambia cómo llega el curso.
router.get('/assignable-courses', handle(req => courseAssignments.listAssignable(req.companyActor)));
router.post('/assignments', handle(req => courseAssignments.assign(req.companyActor, req.body)));
router.patch('/team/:userId/cargo', handle(req => profile.updateCargo(req.companyActor, validId(req.params.userId, 'No encontramos a esta persona en tu empresa.'), req.body?.cargo)));

export default router;
