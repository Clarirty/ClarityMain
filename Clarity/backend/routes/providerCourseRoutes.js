import { safeRouter } from '../utils/asyncRoute.js';

import { validateBody } from '../middleware/validateBody.js';
import { reviewActorFrom } from '../services/courseReviewService.js';
import {
  createProviderCourse,
  createProviderCourseVersion,
  deleteProviderCourse,
  listProviderCourseReviews,
  getProviderCourse,
  listProviderCourses,
  submitProviderCourseForReview,
  withdrawProviderCourseFromReview,
  updateProviderCourse,
  updateProviderCourseContent,
  uploadProviderCourseImage,
} from '../services/providerCourseService.js';
import { sendRouteError } from '../utils/httpErrors.js';
import { courseContentSchema, courseSchema, uploadImageSchema } from '../validations/course.js';
import { routeHandler } from '../utils/routeHandler.js';

// Se monta detrás de `requireProvider` (ver index.js): `req.provider` siempre existe.
const router = safeRouter();

// Los errores de negocio (404/409/400) se devuelven tal cual; cualquier otro es
// interno y no se expone su mensaje.
const baseHandle = routeHandler((res, error) => sendRouteError(res, error, 'No se pudo completar la operación.'));
const handle = (action, status) => baseHandle((req) => action(req.provider, req), status);

router.get('/', handle((scope) => listProviderCourses(scope)));
router.post('/', validateBody(courseSchema), handle((scope, req) => createProviderCourse(scope, req.body), 201));
router.post('/upload-image', validateBody(uploadImageSchema), handle((scope, req) => uploadProviderCourseImage(scope, req.body)));
router.put('/:id', validateBody(courseSchema), handle((scope, req) => updateProviderCourse(scope, req.params.id, req.body)));
router.patch('/:id/content', validateBody(courseContentSchema), handle((scope, req) => updateProviderCourseContent(scope, req.params.id, req.body.content_blocks)));
router.post('/:id/submit', handle((scope, req) => submitProviderCourseForReview(scope, req.params.id, reviewActorFrom(req.auth, req.identity))));
router.post('/:id/withdraw', handle((scope, req) => withdrawProviderCourseFromReview(scope, req.params.id, reviewActorFrom(req.auth, req.identity))));
router.post('/:id/new-version', handle((scope, req) => createProviderCourseVersion(scope, req.params.id, reviewActorFrom(req.auth, req.identity)), 201));
router.get('/:id/reviews', handle((scope, req) => listProviderCourseReviews(scope, req.params.id)));
router.get('/:id', handle((scope, req) => getProviderCourse(scope, req.params.id)));
router.delete('/:id', handle((scope, req) => deleteProviderCourse(scope, req.params.id)));

export default router;
