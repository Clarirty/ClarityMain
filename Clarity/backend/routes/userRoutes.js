import { safeRouter } from '../utils/asyncRoute.js';
import { getUsers, getRoles, getCompanies } from '../services/userService.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = safeRouter();

// Listados de solo lectura para los selectores de Tickets y Laboratorio, que
// usa únicamente el equipo de Clarity: devuelven datos de todas las empresas.
// El alta, edición y baja de usuarios y empresas vive en /api/admin/*.
// GET /api/users
router.get('/', requireAdmin, async (req, res) => {
  try {
    const users = await getUsers();
    res.json(users);
  } catch (error) {
    console.error('Error en getUsers:', error);
    res.status(500).json({ error: 'No pudimos cargar los usuarios.' });
  }
});

// GET /api/users/roles
router.get('/roles', requireAdmin, async (req, res) => {
  try {
    const roles = await getRoles();
    res.json(roles);
  } catch (error) {
    console.error('Error en getRoles:', error);
    res.status(500).json({ error: 'No pudimos cargar los roles.' });
  }
});

// GET /api/users/companies
router.get('/companies', requireAdmin, async (req, res) => {
  try {
    const companies = await getCompanies();
    res.json(companies);
  } catch (error) {
    console.error('Error en getCompanies:', error);
    res.status(500).json({ error: 'No pudimos cargar las empresas.' });
  }
});

export default router;
