import { safeRouter } from '../utils/asyncRoute.js';

import {
  createProvider,
  listProviders,
  resendProviderOwnerInvitation,
  setProviderStatus,
} from '../services/providerAdminService.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';
import { sendError, sendOk, zodFieldErrors } from '../utils/actionResult.js';
import { createCompanySchema } from '../validations/company.js';

// Se monta detrás de `requireAdmin`: solo el equipo interno de Clarity.
import { uuidParams } from '../utils/uuidParam.js';
const router = safeRouter();
uuidParams(router, ['id'], 'No encontramos ese proveedor.');

// GET /api/admin/providers
router.get('/', async (req, res) => {
  try {
    res.json(await listProviders());
  } catch (error) {
    console.error('Error en listProviders:', error);
    sendError(res, 500, 'No pudimos cargar los proveedores.');
  }
});

// POST /api/admin/providers  { name, adminName, adminEmail } — mismo formato que crear una empresa
router.post('/', async (req, res) => {
  const parsed = createCompanySchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  try {
    const result = await createProvider(parsed.data, req.identity);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data, 201);
  } catch (error) {
    console.error('Error en createProvider:', error);
    sendError(res, 500, 'No pudimos crear el proveedor.');
  }
});

// PATCH /api/admin/providers/:id/status  { status: "active" | "inactive" }
router.patch('/:id/status', requireClarityAdmin, async (req, res) => {
  const { status } = req.body;
  if (status !== 'active' && status !== 'inactive') {
    return sendError(res, 400, 'Estado inválido.');
  }
  const result = await setProviderStatus(req.params.id, status);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// POST /api/admin/providers/:id/resend-invitation — reenvía la invitación al jefe
router.post('/:id/resend-invitation', async (req, res) => {
  const result = await resendProviderOwnerInvitation(req.params.id, req.identity);
  if (!result.ok) return sendError(res, 422, result.error);
  sendOk(res, result.data);
});

export default router;
