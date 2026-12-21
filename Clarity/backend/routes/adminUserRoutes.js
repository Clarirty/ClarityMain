import { safeRouter } from '../utils/asyncRoute.js';

import { deleteUserAccount, getUser, listUsers } from '../services/adminUserService.js';
import { sendError, sendOk } from '../utils/actionResult.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';

import { uuidSchema } from '../validations/ids.js';
const router = safeRouter();

// GET /api/admin/users
router.get('/', async (req, res) => {
  try {
    res.json(await listUsers(req));
  } catch (error) {
    console.error('Error en listUsers:', error);
    sendError(res, 500, 'No pudimos cargar los usuarios.');
  }
});

// GET /api/admin/users/:id
router.get('/:id', async (req, res) => {
  // Aquí el id es el de la base (uuid). En el DELETE es el de WorkOS, por eso no se valida con router.param.
  if (!uuidSchema.safeParse(req.params.id).success) return sendError(res, 404, 'No encontramos ese usuario.');
  try {
    const user = await getUser(req.params.id);
    if (!user) return sendError(res, 404, 'No encontramos ese usuario.');
    res.json(user);
  } catch (error) {
    console.error('Error en getUser:', error);
    sendError(res, 500, 'No pudimos cargar el usuario.');
  }
});

// DELETE /api/admin/users/:id — borrado real y permanente, ver deleteUserAccount.
router.delete('/:id', requireClarityAdmin, async (req, res) => {
  const result = await deleteUserAccount(req.params.id, req.auth.userId);
  if (!result.ok) return sendError(res, 422, result.error);
  sendOk(res, result.data);
});

export default router;
