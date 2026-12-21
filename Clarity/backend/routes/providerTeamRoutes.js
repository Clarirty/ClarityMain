import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';

import { validateBody } from '../middleware/validateBody.js';
import { ProviderCourseError } from '../services/providerCourseService.js';
import { inviteInstructor, listProviderTeam, removeTeamMember, revokeTeamInvitation } from '../services/providerTeamService.js';
import { routeHandler } from '../utils/routeHandler.js';

// Se monta detrás de `requireProvider`; además, todo el equipo es solo del jefe.
const router = safeRouter();

router.use((req, res, next) => {
  if (req.provider.providerRole !== 'owner') {
    return res.status(403).json({ error: 'Solo el jefe de la corporación puede gestionar el equipo.' });
  }
  next();
});

const inviteInstructorSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo'),
  email: z.string().trim().toLowerCase().max(254, 'El correo es demasiado largo').email('Ingresa un correo válido'),
});

// Solo se muestran los errores propios del módulo; cualquier otro (WorkOS, base de datos) es interno.
const baseHandle = routeHandler((res, error) => {
  if (error instanceof ProviderCourseError) return res.status(error.status).json({ error: error.message });
  console.error('[provider-team]', error);
  return res.status(500).json({ error: 'No se pudo completar la operación.' });
});
const handle = (action, status) => baseHandle((req) => action(req.provider, req), status);

router.get('/', handle((scope) => listProviderTeam(scope)));
router.post(
  '/invitations',
  validateBody(inviteInstructorSchema),
  handle((scope, req) => inviteInstructor(scope, req.body, req.identity?.id), 201)
);
router.delete('/invitations/:id', handle((scope, req) => revokeTeamInvitation(scope, req.params.id)));
router.delete('/members/:source/:id', handle((scope, req) => removeTeamMember(scope, req.params.source, req.params.id)));

export default router;
