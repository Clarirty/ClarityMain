import { safeRouter } from '../utils/asyncRoute.js';
import { validateBody } from '../middleware/validateBody.js';
import { createAccessRequestService } from '../services/accessRequestService.js';
import { accessRequestSchema } from '../validations/accessRequest.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

/** Formulario público de la landing: sin sesión. El tope por IP se monta en app.js. */
const router = safeRouter();
const accessRequests = createAccessRequestService();

const handle = routeHandler((res, error) =>
  sendStatusError(res, error, { label: 'access-requests', fallback: 'No pudimos registrar la solicitud. Intente de nuevo en unos minutos.' }));

// Siempre la misma respuesta: no revela si el correo ya había pedido acceso ni si se descartó.
router.post('/', validateBody(accessRequestSchema), handle(async (req, res) => {
  await accessRequests.submit(req.body);
  res.status(201);
  return { ok: true };
}));

export default router;
