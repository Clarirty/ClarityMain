import { safeRouter } from '../utils/asyncRoute.js';

import { getClarityOrganizationId } from '../config/workos.js';
import {
  deleteAdminAccess,
  inviteAdmin,
  listAdminInvitations,
  listAdmins,
  reactivateAdminAccess,
  revokeAdminAccess,
} from '../services/adminTeamService.js';
import { revokeInvitation } from '../services/invitationService.js';
import { sendError, sendOk, zodFieldErrors } from '../utils/actionResult.js';
import { inviteAdminSchema } from '../validations/invitation.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';

import { uuidParams } from '../utils/uuidParam.js';
const router = safeRouter();
uuidParams(router, ['invitationId'], 'No encontramos esa invitación.');

// GET /api/admin/admins — equipo interno de Clarity Learning
router.get('/', async (req, res) => {
  try {
    res.json(await listAdmins());
  } catch (error) {
    console.error('Error en listAdmins:', error);
    sendError(res, 500, 'No pudimos cargar el equipo administrador.');
  }
});

// GET /api/admin/admins/invitations
router.get('/invitations', async (req, res) => {
  try {
    res.json(await listAdminInvitations());
  } catch (error) {
    console.error('Error en listAdminInvitations:', error);
    sendError(res, 500, 'No pudimos cargar las invitaciones del equipo.');
  }
});

// POST /api/admin/admins/invitations  { name, email }
router.post('/invitations', requireClarityAdmin, async (req, res) => {
  const parsed = inviteAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  try {
    const result = await inviteAdmin(parsed.data, req.identity);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data, 201);
  } catch (error) {
    console.error('Error en inviteAdmin:', error);
    sendError(res, 500, 'No pudimos crear la invitación.');
  }
});

// DELETE /api/admin/admins/invitations/:invitationId
router.delete('/invitations/:invitationId', requireClarityAdmin, async (req, res) => {
  const result = await revokeInvitation(req.params.invitationId, getClarityOrganizationId());
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/admins/:membershipId/deactivate (la persona afectada sale de la membresía)
router.patch('/:membershipId/deactivate', requireClarityAdmin, async (req, res) => {
  const result = await revokeAdminAccess(req.params.membershipId, req.auth.userId);
  if (!result.ok) return sendError(res, result.status ?? 422, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/admins/:membershipId/reactivate
router.patch('/:membershipId/reactivate', requireClarityAdmin, async (req, res) => {
  const result = await reactivateAdminAccess(req.params.membershipId);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// DELETE /api/admin/admins/:membershipId
router.delete('/:membershipId', requireClarityAdmin, async (req, res) => {
  const result = await deleteAdminAccess(req.params.membershipId, req.auth.userId);
  if (!result.ok) return sendError(res, result.status ?? 422, result.error);
  sendOk(res, result.data);
});

export default router;
