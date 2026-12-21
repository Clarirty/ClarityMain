import { safeRouter } from '../utils/asyncRoute.js';
import { z } from 'zod';
import { resolveLmsIdentity } from '../services/identityService.js';
import { uuidSchema } from '../validations/ids.js';
import { createDiagnosticExamService } from '../services/diagnostic/diagnosticExamService.js';
import { createSupabaseDiagnosticRepository } from '../services/diagnostic/diagnosticRepository.js';
import { diagnosticError, sendDiagnosticError } from '../services/diagnostic/diagnosticErrors.js';
import { getAssignmentService } from '../services/diagnostic/assignment/index.js';
import { createAuditRecorder } from '../services/diagnostic/banks/auditEvents.js';
import { createSupabaseBankRepository } from '../services/diagnostic/banks/bankRepository.js';
import { reconcileDiagnosticLearningNeeds } from '../services/learningAssignmentService.js';
import { routeHandler } from '../utils/routeHandler.js';

const router = safeRouter();
const diagnostic = createDiagnosticExamService(createSupabaseDiagnosticRepository(), {
  assign: (userId, options) => getAssignmentService().assignExam(userId, options),
  audit: createAuditRecorder(createSupabaseBankRepository()),
});

const submitSchema = z.object({
  answers: z.array(z.object({ question_id: z.string().min(1), answer_index: z.number().int() })).min(1).max(200),
});

// Todo lo que ve o envía la persona se limita a su propia identidad de sesión.
router.use(async (req, res, next) => {
  try {
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor?.id || actor.accountStatus !== 'active') return res.status(403).json({ error: 'Necesitas una cuenta activa para ver tus evaluaciones.' });
    req.learner = actor;
    next();
  } catch (error) {
    next(error);
  }
});

const handle = routeHandler((res, error) => sendDiagnosticError(res, error, 'diagnostic'));

router.get('/pending', handle(async (req, res) => res.json(await diagnostic.getPending(req.learner))));

router.get('/results', handle(async (req, res) => res.json({ results: await diagnostic.listResults(req.learner.id) })));

router.post('/:id/submit', handle(async (req, res) => {
  if (!uuidSchema.safeParse(req.params.id).success) throw diagnosticError(400, 'INVALID_EXAM_ID', 'Identificador de examen inválido.');
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) throw diagnosticError(400, 'INCOMPLETE_ANSWERS', 'Responde todas las preguntas antes de enviar el examen.');
  const result = await diagnostic.submitExam(req.learner.id, req.params.id, parsed.data.answers, { companyId: req.learner.company_id });
  try {
    result.learning = await reconcileDiagnosticLearningNeeds(req.learner, result.bySkill);
  } catch (error) {
    // El examen ya se calificó correctamente. No se lo hacemos repetir por
    // una indisponibilidad puntual de la conciliación; la necesidad queda
    // reintentable desde el flujo de diagnóstico/operación.
    console.error('[diagnostic] no se pudo conciliar aprendizaje:', error);
    result.learning = { registered: 0, fulfilled: 0, pending: true };
  }
  res.json(result);
}));

export default router;
