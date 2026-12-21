import { safeRouter } from '../utils/asyncRoute.js';
import multer from 'multer';

import {
  createCompany,
  deleteCompany,
  getCompany,
  isClientOrganization,
  getCompanyCourseCapacity,
  listCompanies,
  listCompanyOptions,
  setAdminsTrain,
  setCompanyStatus,
} from '../services/companyAdminService.js';
import { previewEmployeeList, uploadEmployeeList } from '../services/bulkInvitationService.js';
import {
  inviteUser,
  listCompanyInvitations,
  listCompanyMembers,
  revokeInvitation,
  updateEmployeeCargo,
} from '../services/invitationService.js';
import { deactivateMembership, deleteMembership, reactivateMembership, updateMembershipRole } from '../services/membershipService.js';
import {
  MAX_POSITION_NAME_LENGTH,
  createCompanyPosition,
  deleteCompanyPosition,
  listCompanyPositions,
  uploadCompanyPositions,
} from '../services/positionService.js';
import { sendError, sendOk, zodFieldErrors } from '../utils/actionResult.js';
import { ensureCompanyProfile, getCompanyContext, saveCompanyContext } from '../services/companyContextService.js';
import { createCompanySchema } from '../validations/company.js';
import { saveContextSchema } from '../validations/companyContext.js';
import { inviteUserSchema } from '../validations/invitation.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';
import { cleanPositionName } from '../utils/positionKey.js';

import { uuidParams } from '../utils/uuidParam.js';
const router = safeRouter();
// OJO: aquí `:id` es el id de organización de WorkOS (org_…), no un uuid; solo se validan los de la base.
uuidParams(router, ['invitationId', 'positionId'], 'No encontramos lo que buscas en esta empresa.');

// Todo lo que cuelga de `/:id` opera sobre una empresa cliente. Sin esta
// guarda, el id de la Organization interna o de un proveedor pasaba tal cual
// a los servicios y permitía borrar o alterar a quien no es una empresa.
router.param('id', async (req, res, next, id) => {
  try {
    // Esta guarda corre antes que la de cada ruta: sin esto, un `member` recibía 404 ("no existe") en una acción
    // solo-admin sobre una empresa inexistente, y 403 sobre una real, y así sabía cuáles existen.
    const adminOnly = req.route?.stack?.some(layer => layer.handle === requireClarityAdmin);
    if (adminOnly && req.auth?.clarityRole !== 'admin') return requireClarityAdmin(req, res, next);
    if (!(await isClientOrganization(id))) return sendError(res, 404, 'No encontramos esa empresa.');
    next();
  } catch (error) {
    console.error('Error al verificar la empresa:', error);
    sendError(res, 500, 'No pudimos verificar la empresa.');
  }
});

// Excel en memoria (no en disco): se lee y se descarta en el mismo request,
// no hace falta persistirlo. Tope de 10MB — un archivo de empleados nunca
// debería acercarse a eso.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// GET /api/admin/companies
router.get('/', async (req, res) => {
  try {
    res.json(await listCompanies(req));
  } catch (error) {
    console.error('Error en listCompanies:', error);
    sendError(res, 500, 'No pudimos cargar las empresas.');
  }
});

// GET /api/admin/companies/options — para selectores (invitar, etc.)
router.get('/options', async (req, res) => {
  try {
    res.json(await listCompanyOptions());
  } catch (error) {
    console.error('Error en listCompanyOptions:', error);
    sendError(res, 500, 'No pudimos cargar las empresas.');
  }
});

// POST /api/admin/companies
router.post('/', async (req, res) => {
  const parsed = createCompanySchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  try {
    const result = await createCompany(parsed.data, req.identity);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data, 201);
  } catch (error) {
    console.error('Error en createCompany:', error);
    sendError(res, 500, 'No pudimos crear la empresa.');
  }
});

// GET /api/admin/companies/:id
router.get('/:id', async (req, res) => {
  try {
    const company = await getCompany(req.params.id);
    if (!company) return sendError(res, 404, 'No encontramos esa empresa.');
    res.json(company);
  } catch (error) {
    console.error('Error en getCompany:', error);
    sendError(res, 500, 'No pudimos cargar la empresa.');
  }
});

// GET /api/admin/companies/:id/context — información de la empresa (versión final + original)
router.get('/:id/context', async (req, res) => {
  try {
    const context = await getCompanyContext(req.params.id);
    ensureCompanyProfile(req.params.id, context);
    res.json({ ok: true, data: context });
  } catch {
    sendError(res, 500, 'No pudimos cargar la información de la empresa.');
  }
});

// PUT /api/admin/companies/:id/context — el equipo de Clarity corrige lo que dijo la empresa
router.put('/:id/context', async (req, res) => {
  const parsed = saveContextSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }
  const result = await saveCompanyContext(req.params.id, parsed.data, req.identity?.id);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// GET /api/admin/companies/:id/course-capacity
router.get('/:id/course-capacity', async (req, res) => {
  try {
    const capacity = await getCompanyCourseCapacity(req.params.id);
    if (!capacity) return sendError(res, 404, 'Esta empresa todavía no tiene un perfil de aprendizaje vinculado.');
    res.json(capacity);
  } catch (error) {
    console.error('Error en getCompanyCourseCapacity:', error);
    sendError(res, 500, 'No pudimos cargar la capacidad de cursos.');
  }
});

// PATCH /api/admin/companies/:id/status  { status: "active" | "inactive" }
router.patch('/:id/status', requireClarityAdmin, async (req, res) => {
  const { status } = req.body;
  if (status !== 'active' && status !== 'inactive') {
    return sendError(res, 400, 'Estado inválido.');
  }
  const result = await setCompanyStatus(req.params.id, status);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/companies/:id/admins-train  { enabled: boolean }
router.patch('/:id/admins-train', requireClarityAdmin, async (req, res) => {
  if (typeof req.body.enabled !== 'boolean') return sendError(res, 400, 'Valor inválido.');
  const result = await setAdminsTrain(req.params.id, req.body.enabled);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// DELETE /api/admin/companies/:id — borrado real y permanente, ver deleteCompany.
router.delete('/:id', requireClarityAdmin, async (req, res) => {
  const result = await deleteCompany(req.params.id);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// GET /api/admin/companies/:id/members
router.get('/:id/members', async (req, res) => {
  try {
    res.json(await listCompanyMembers(req.params.id));
  } catch (error) {
    console.error('Error en listCompanyMembers:', error);
    sendError(res, 500, 'No pudimos cargar los miembros de la empresa.');
  }
});

// GET /api/admin/companies/:id/invitations
router.get('/:id/invitations', async (req, res) => {
  try {
    res.json(await listCompanyInvitations(req.params.id));
  } catch (error) {
    console.error('Error en listCompanyInvitations:', error);
    sendError(res, 500, 'No pudimos cargar las invitaciones de la empresa.');
  }
});

// POST /api/admin/companies/:id/invitations  { cedula, name, cargo, email }
router.post('/:id/invitations', async (req, res) => {
  const parsed = inviteUserSchema.safeParse({ ...req.body, organizationId: req.params.id });
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  try {
    const company = await getCompany(req.params.id);
    if (!company) return sendError(res, 404, 'No encontramos esa empresa.');

    const result = await inviteUser(parsed.data, req.identity, company);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data, 201);
  } catch (error) {
    console.error('Error en inviteUser:', error);
    sendError(res, 500, 'No pudimos crear la invitación.');
  }
});

// DELETE /api/admin/companies/:id/invitations/:invitationId
router.delete('/:id/invitations/:invitationId', requireClarityAdmin, async (req, res) => {
  const result = await revokeInvitation(req.params.invitationId, req.params.id);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/companies/:id/members/:membershipId/deactivate
router.patch('/:id/members/:membershipId/deactivate', requireClarityAdmin, async (req, res) => {
  const result = await deactivateMembership(req.params.membershipId, req.params.id);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/companies/:id/members/:membershipId/reactivate
router.patch('/:id/members/:membershipId/reactivate', async (req, res) => {
  const result = await reactivateMembership(req.params.membershipId, req.params.id);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/companies/:id/members/:membershipId/role  { roleSlug: "admin" | "member" }
router.patch('/:id/members/:membershipId/role', requireClarityAdmin, async (req, res) => {
  const result = await updateMembershipRole(req.params.membershipId, req.params.id, req.body.roleSlug);
  if (!result.ok) return sendError(res, result.status ?? 422, result.error);
  sendOk(res, result.data);
});

// PATCH /api/admin/companies/:id/members/:email/cargo  { cargo } — corrige el
// cargo registrado (company_roster), no una membresía; va por email
// porque ese registro no tiene un id de membresía asociado.
router.patch('/:id/members/:email/cargo', async (req, res) => {
  const cargo = typeof req.body.cargo === 'string' ? cleanPositionName(req.body.cargo) : '';
  if (!cargo) return sendError(res, 400, 'El cargo es requerido.');
  if (cargo.length > MAX_POSITION_NAME_LENGTH) return sendError(res, 400, `El cargo admite hasta ${MAX_POSITION_NAME_LENGTH} caracteres.`);

  const result = await updateEmployeeCargo(req.params.id, req.params.email, cargo);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// DELETE /api/admin/companies/:id/members/:membershipId
router.delete('/:id/members/:membershipId', requireClarityAdmin, async (req, res) => {
  const result = await deleteMembership(req.params.membershipId, req.params.id);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// GET /api/admin/companies/:id/positions — catálogo de cargos de la empresa
router.get('/:id/positions', async (req, res) => {
  try {
    res.json(await listCompanyPositions(req.params.id));
  } catch (error) {
    console.error('Error en listCompanyPositions:', error);
    sendError(res, 500, 'No pudimos cargar los cargos de la empresa.');
  }
});

// POST /api/admin/companies/:id/positions  { name }
router.post('/:id/positions', async (req, res) => {
  const name = typeof req.body.name === 'string' ? cleanPositionName(req.body.name) : '';
  if (!name) return sendError(res, 400, 'El nombre del cargo es requerido.');
  if (name.length > MAX_POSITION_NAME_LENGTH) {
    return sendError(res, 400, `El nombre del cargo admite hasta ${MAX_POSITION_NAME_LENGTH} caracteres.`);
  }

  const result = await createCompanyPosition(req.params.id, name);
  if (!result.ok) return sendError(res, 422, result.error);
  sendOk(res, result.data, 201);
});

// POST /api/admin/companies/:id/positions/upload — multipart/form-data, campo "file".
// Un cargo por fila en la primera columna del Excel.
router.post('/:id/positions/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return sendError(res, 400, 'Selecciona un archivo de Excel.');
  }
  const result = await uploadCompanyPositions(req.params.id, req.file.buffer);
  if (!result.ok) return sendError(res, 422, result.error);
  sendOk(res, result.data);
});

// DELETE /api/admin/companies/:id/positions/:positionId
router.delete('/:id/positions/:positionId', requireClarityAdmin, async (req, res) => {
  const result = await deleteCompanyPosition(req.params.positionId, req.params.id);
  if (!result.ok) return sendError(res, result.status ?? 500, result.error);
  sendOk(res, result.data);
});

// POST /api/admin/companies/:id/employees/preview — multipart/form-data, campo "file".
// Solo lee el Excel y devuelve las filas; no guarda nada ni manda invitaciones.
router.post('/:id/employees/preview', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return sendError(res, 400, 'Selecciona un archivo de Excel.');
  }
  try {
    const result = await previewEmployeeList(req.params.id, req.file.buffer);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data);
  } catch (error) {
    console.error('Error en previewEmployeeList:', error);
    sendError(res, 500, 'No pudimos leer el archivo.');
  }
});

// POST /api/admin/companies/:id/employees/upload — multipart/form-data, campo "file"
router.post('/:id/employees/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return sendError(res, 400, 'Selecciona un archivo de Excel.');
  }
  try {
    const result = await uploadEmployeeList(req.params.id, req.file.buffer, req.file.originalname, req.identity);
    if (!result.ok) return sendError(res, 422, result.error);
    sendOk(res, result.data);
  } catch (error) {
    console.error('Error en uploadEmployeeList:', error);
    sendError(res, 500, 'No pudimos procesar el archivo.');
  }
});

export default router;
