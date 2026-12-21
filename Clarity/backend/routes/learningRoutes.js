import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';
import { notifyingWriteLimiter, quizAttemptLimiter } from '../middleware/rateLimits.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { translateCourseError } from '../services/coursePolicy.js';
import { uuidSchema } from '../validations/ids.js';
import { statusError } from '../utils/httpErrors.js';
import { createLearningProgressService } from '../services/learningProgressService.js';
import { createLearningService } from '../services/learningService.js';
import { matchesLearningScope } from '../services/learningPolicy.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

const router = safeRouter();
const learning = createLearningService();
const progress = createLearningProgressService();
router.use(async (req, res, next) => {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || !actor.company_id || actor.accountStatus !== 'active') return res.status(403).json({ error: 'Necesitas una cuenta activa vinculada a una organización.' });
    req.learner = actor;
    next();
  } catch (error) { next(error); }
});

const handle = routeHandler((res, cause) => {
  let error = translateCourseError(cause);
  if (cause.message?.includes('LEARNING_CONTEXT_CONFLICT')) error = statusError(409, 'LEARNING_CONTEXT_CONFLICT', 'Tus objetivos cambiaron en otra pestaña. Recarga el contexto y revisa tu edición antes de guardar.');
  if (cause.message?.includes('INVALID_INTERESTS')) error = statusError(400, 'INVALID_INTERESTS', 'Revisa las áreas seleccionadas; algunas ya no están disponibles.');
  if (cause.message?.includes('LEARNING_CONTEXT_FORBIDDEN')) error = statusError(403, 'LEARNING_CONTEXT_FORBIDDEN', 'No puedes modificar el contexto de otra persona u organización.');
  return sendStatusError(res, error, { label: 'learning', fallback: 'No pudimos cargar tu aprendizaje. Intenta de nuevo.' });
});

router.get('/context', handle(async (req, res) => res.json(await learning.context(req.learner))));
router.put('/context', notifyingWriteLimiter, handle(async (req, res) => res.json(await learning.saveContext(req.learner, req.body))));
router.get('/catalog', handle(async (req, res) => res.json(await learning.catalog(req.learner))));
router.get('/taxonomy', handle(async (req, res) => res.json(await learning.taxonomy())));
router.get('/courses/:id', handle(async (req, res) => {
  if (!uuidSchema.safeParse(req.params.id).success) throw statusError(400, 'INVALID_COURSE_ID', 'Identificador de curso inválido.');
  res.json(await learning.readCourse(req.learner, req.params.id));
}));
router.post('/enrollments', handle(async (req, res) => {
  if (!matchesLearningScope(req.learner, req.body)) throw statusError(401, 'SESSION_SCOPE_CHANGED', 'Tu cuenta u organización cambió. Recarga la página antes de inscribirte.');
  if (!uuidSchema.safeParse(req.body.course_id).success) throw statusError(400, 'INVALID_COURSE_ID', 'Selecciona un curso válido.');
  res.status(201).json(await learning.enroll(req.learner, req.body.course_id));
}));
// El avance lo registra el servidor (ver learningProgressService): el navegador ya no declara qué bloques terminó.
const blockIdSchema = z.union([z.string().trim().min(1).max(200), z.number().int()]);
const enrollmentGuard = (req, message) => {
  if (!uuidSchema.safeParse(req.params.id).success) throw statusError(400, 'INVALID_ENROLLMENT_ID', 'No encontramos la inscripción del curso.');
  if (!matchesLearningScope(req.learner, req.body)) throw statusError(401, 'SESSION_SCOPE_CHANGED', message);
};
const parseBlockId = value => {
  const parsed = blockIdSchema.safeParse(value);
  if (!parsed.success) throw statusError(400, 'INVALID_LEARNING_PROGRESS', 'No pudimos guardar el avance de este curso.');
  return parsed.data;
};

// Solo recuerda en qué módulo va la persona (para retomar el curso); no cuenta como avance.
router.patch('/enrollments/:id/progress', handle(async req => {
  enrollmentGuard(req, 'Tu cuenta u organización cambió. Recarga la página antes de guardar el avance.');
  const last = req.body.last_block_id === null ? null : parseBlockId(req.body.last_block_id);
  return progress.savePosition(req.learner, req.params.id, last);
}));
router.post('/enrollments/:id/blocks/:blockId/complete', handle(async req => {
  enrollmentGuard(req, 'Tu cuenta u organización cambió. Recarga la página antes de continuar.');
  const next = req.body.next_block_id === undefined || req.body.next_block_id === null ? null : parseBlockId(req.body.next_block_id);
  return progress.completeBlock(req.learner, req.params.id, parseBlockId(req.params.blockId), next);
}));
router.post('/enrollments/:id/blocks/:blockId/quiz', quizAttemptLimiter, handle(async req => {
  enrollmentGuard(req, 'Tu cuenta u organización cambió. Recarga la página antes de responder.');
  return progress.submitQuiz(req.learner, req.params.id, parseBlockId(req.params.blockId), req.body.answers);
}));

export default router;
