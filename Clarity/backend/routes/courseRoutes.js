import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';
import { notifyingWriteLimiter } from '../middleware/rateLimits.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';
import { requireCourseManager } from '../middleware/requireCourseManager.js';
import { createCourseManagementService } from '../services/courseManagementService.js';
import { translateCourseError } from '../services/coursePolicy.js';
import { statusError } from '../utils/httpErrors.js';
import { uuidSchema } from '../validations/ids.js';
import { validateBody } from '../middleware/validateBody.js';
import { claimReview, decideCourse, listReviewEvents, releaseReview, reviewActorFrom } from '../services/courseReviewService.js';
import { deleteCourseByTeam, updateCourseByTeam, updateCourseContentByTeam } from '../services/courseService.js';
import { uploadCourseImage } from '../services/courses/courseImages.js';
import { createCourseImportService, IMPORT_MAX_FILES } from '../services/courses/courseImportService.js';
import { updateCourseStatus } from '../services/courses/courseStatus.js';
import { courseContentSchema, courseReviewSchema, courseSchema, courseStatusSchema, uploadImageSchema } from '../validations/course.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';
import { paginate } from '../utils/pagination.js';

const router = safeRouter();
const courses = createCourseManagementService();
const imports = createCourseImportService(undefined, { save: courses.save });
router.use(requireCourseManager);

const handle = routeHandler((res, cause) => sendStatusError(res, translateCourseError(cause), { label: 'courses', fallback: 'No pudimos completar la operación. Intenta de nuevo.' }));

// Antes de las rutas con :id, que también encajarían con este camino.
router.put('/due-policy', handle(async (req, res) => {
  const days = z.number().int().min(1).max(365).nullable();
  const parsed = z.object({ exam_days: days }).safeParse({ exam_days: req.body.exam_days });
  if (!parsed.success) throw statusError(400, 'INVALID_DUE_POLICY', 'Ingresa un plazo entero entre 1 y 365 días, o déjalo vacío para no fijar plazo.');
  res.json(await courses.setDuePolicy(req.courseActor, parsed.data));
}));

router.param('id', async (req, res, next, id) => {
  if (!uuidSchema.safeParse(id).success) return res.status(400).json({ error: 'Identificador de curso inválido.' });
  try {
    req.isProviderCourse = await courses.isProviderCourse(id);
    next();
  } catch (error) {
    next(error);
  }
});

// Solo el equipo de Clarity: revisión de cursos de proveedor y su historial.
const requireTeam = (req, res, next) => (req.courseActor.role === 'Developer' ? next() : res.status(403).json({ error: 'Esta acción es del equipo de Clarity.' }));
// Borrar cursos y cambiar cupos: el equipo de Clarity lo hace solo con rol `admin` (un `member` edita, no destruye). Una empresa sigue gestionando los suyos.
const requireClarityAdminIfTeam = (req, res, next) => (req.courseActor.role === 'Developer' ? requireClarityAdmin(req, res, next) : next());
// Pasa a la ruta siguiente (la de gestión de empresas) si el curso no es de un proveedor.
const providerCoursesOnly = (req, res, next) => (req.isProviderCourse ? next() : next('route'));
const handleTeam = action => handle(async (req, res) => res.json(await action(req)));

// Carga masiva desde Markdown (solo equipo de Clarity): vista previa sin guardar y carga como borradores.
// Cada archivo .md es un curso: hasta 50 por carga, 1 MB cada uno y 6 MB en total.
const IMPORT_FILE_MAX = 1_000_000;
const IMPORT_TOTAL_MAX = 6_000_000;
const importSchema = z.object({
  files: z.array(z.object({ name: z.string().trim().min(1).max(200), content: z.string().max(IMPORT_FILE_MAX) })).min(1).max(IMPORT_MAX_FILES),
}).refine(body => body.files.reduce((sum, file) => sum + file.content.length, 0) <= IMPORT_TOTAL_MAX);
router.post('/import/preview', requireTeam, validateBody(importSchema), handleTeam(req => imports.preview(req.courseActor, req.body.files)));
router.post('/import', requireTeam, validateBody(importSchema), handleTeam(req => imports.run(req.courseActor, req.body.files)));

router.patch('/:id/review', requireTeam, requireClarityAdmin, validateBody(courseReviewSchema), handleTeam(req => decideCourse(reviewActorFrom(req.auth, req.courseActor), req.params.id, req.body.decision, req.body.notes)));
router.post('/:id/claim', requireTeam, requireClarityAdmin, handleTeam(req => claimReview(reviewActorFrom(req.auth, req.courseActor), req.params.id)));
router.post('/:id/release', requireTeam, requireClarityAdmin, handleTeam(req => releaseReview(reviewActorFrom(req.auth, req.courseActor), req.params.id)));
router.get('/:id/reviews', requireTeam, handleTeam(req => listReviewEvents(req.params.id)));

// Cursos de proveedor: Developer puede gestionarlos en cualquier estado; el proveedor conserva su revisión.
router.put('/:id', providerCoursesOnly, requireTeam, validateBody(courseSchema), handleTeam(req => updateCourseByTeam(req.params.id, req.body, true)));
router.patch('/:id/status', providerCoursesOnly, requireTeam, validateBody(courseStatusSchema), handleTeam(req => updateCourseStatus(req.params.id, req.body.status)));
router.patch('/:id/content', providerCoursesOnly, requireTeam, validateBody(courseContentSchema), handleTeam(req => updateCourseContentByTeam(req.params.id, req.body.content_blocks, true)));
router.delete('/:id', providerCoursesOnly, requireTeam, requireClarityAdmin, handleTeam(req => deleteCourseByTeam(req.params.id, true)));

router.get('/context', handle(async (req, res) => res.json(await courses.context(req.courseActor))));
router.get('/companies/search', handle(async (req, res) => {
  const parsed = z.string().trim().max(100).safeParse(req.query.q ?? '');
  if (!parsed.success) throw statusError(400, 'INVALID_COMPANY_SEARCH', 'La búsqueda debe tener 100 caracteres o menos.');
  res.json(await courses.searchCompanies(req.courseActor, parsed.data));
}));
router.get('/companies/lookup', handle(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').filter(Boolean);
  if (ids.length > 100 || ids.some(id => !uuidSchema.safeParse(id).success)) throw statusError(400, 'INVALID_COMPANY_IDS', 'Revisa las organizaciones seleccionadas.');
  res.json(await courses.lookupCompanies(req.courseActor, ids));
}));
router.get('/taxonomy', handle(() => courses.taxonomy()));
router.get('/content-needs', handle(async (req, res) => res.json(await courses.listContentNeeds(req.courseActor))));
router.get('/', handle(async (req, res) => res.json(paginate(req, res, await courses.list(req.courseActor)))));
router.get('/:id', handle(req => courses.viewCourse(req.courseActor, req.params.id)));
// Antes de confirmar un borrado: cuántas personas tienen el curso (su avance se borra con él).
router.get('/:id/deletion-impact', handle(req => courses.deletionImpact(req.courseActor, req.params.id)));
// Cómo llega un curso ajeno (de Clarity o de un proveedor) a la gente de la empresa del admin.
router.get('/:id/access', handle(req => courses.getAccess(req.courseActor, req.params.id)));
router.put('/:id/access', handle(req => courses.setAccess(req.courseActor, req.params.id, req.body)));
router.post('/', handle(async (req, res) => res.status(201).json(await courses.save(req.courseActor, req.body))));
router.put('/:id', handle(async (req, res) => res.json(await courses.save(req.courseActor, req.body, req.params.id))));
router.patch('/:id/status', validateBody(courseStatusSchema), handle(async (req, res) => {
  const previous = await courses.readForResave(req.courseActor, req.params.id);
  res.json(await courses.save(req.courseActor, { ...previous, status: req.body.status }, previous.id));
}));
router.patch('/:id/content', validateBody(courseContentSchema), handle(async (req, res) => {
  const previous = await courses.readForResave(req.courseActor, req.params.id);
  res.json(await courses.save(req.courseActor, { ...previous, content_blocks: req.body.content_blocks }, previous.id));
}));
router.delete('/:id', requireClarityAdminIfTeam, handle(async (req, res) => res.json(await courses.remove(req.courseActor, req.params.id))));

router.put('/companies/:companyId/limit', requireClarityAdminIfTeam, handle(async (req, res) => {
  const parsed = z.object({ companyId: uuidSchema, limit: z.number().int().min(0).max(100000) }).safeParse({ companyId: req.params.companyId, limit: req.body.limit });
  if (!parsed.success) throw statusError(400, 'INVALID_LIMIT', 'Ingresa un cupo entero entre 0 y 100000.');
  res.json(await courses.setLimit(req.courseActor, parsed.data.companyId, parsed.data.limit));
}));

router.post('/quota-request', notifyingWriteLimiter, handle(req => courses.requestQuota(req.courseActor, req.body), 201));

// El bucket heredado es público: no usarlo para imágenes de borradores privados.
router.post('/upload-image', validateBody(uploadImageSchema), handle(async (req, res) => {
  if (req.courseActor.role !== 'Developer' || req.body.courseId !== 'tickets') {
    throw statusError(403, 'PRIVATE_ASSETS_REQUIRED', 'Las imágenes del curso se guardan dentro de su contenido privado.');
  }
  res.json(await uploadCourseImage(req.body));
}));

export default router;
