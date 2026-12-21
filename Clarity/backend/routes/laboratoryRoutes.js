import { safeRouter } from '../utils/asyncRoute.js';
import {
  getSkillsForJobTitle,
  approveJobTitleSkills,
  generateDiagnosticExam,
  regenerateCompetency,
  saveDefinitiveExam,
  getAllExams,
  getExamDetail,
  getExamReport,
  getTargetContext,
  deleteExamVersion,
} from '../services/laboratoryService.js';
import { validateBody } from '../middleware/validateBody.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { uuidSchema } from '../validations/ids.js';
import { diagnosticError, sendDiagnosticError } from '../services/diagnostic/diagnosticErrors.js';
import { approveSkillsSchema, generateExamSchema, regenerateSkillSchema, resolveSkillsSchema } from '../validations/laboratory.js';
import { routeHandler } from '../utils/routeHandler.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';
import bankRoutes from './laboratoryBankRoutes.js';

const router = safeRouter();

// Bancos de preguntas por empresa y cargo (pestaña "Por cargo").
router.use('/banks', bankRoutes);

const handle = routeHandler((res, error) => sendDiagnosticError(res, error, 'laboratory'));

const uuidParam = (value, code, message) => {
  if (!uuidSchema.safeParse(value).success) throw diagnosticError(400, code, message);
  return value;
};
const examId = req => uuidParam(req.params.id, 'INVALID_EXAM_ID', 'Identificador de examen inválido.');
const targetUserId = req => uuidParam(req.params.userId, 'INVALID_USER_ID', 'Identificador de trabajador inválido.');

// 1. Resolver habilidades por cargo
router.post('/resolve-skills', validateBody(resolveSkillsSchema), handle(async (req, res) => {
  res.json(await getSkillsForJobTitle(req.body.jobTitle));
}));

// 2. Aprobar habilidades para un cargo
router.post('/approve-skills', validateBody(approveSkillsSchema), handle(async (req, res) => {
  // Quién aprueba sale de la sesión, nunca del body.
  const actor = await resolveLmsIdentity(req.auth);
  const { jobTitle, skillIds } = req.body;
  res.json({ success: true, data: await approveJobTitleSkills(jobTitle, skillIds, actor?.id ?? null) });
}));

// 3. Generar las preguntas de una nueva versión (no guarda nada)
router.post('/generate-exam', validateBody(generateExamSchema), handle(async (req, res) => {
  const { userId, jobTitle, skillIds } = req.body;
  res.json(await generateDiagnosticExam({ userId, jobTitle, skillIds }));
}));

// 4. Regenerar las preguntas de una sola competencia
router.post('/regenerate-skill', validateBody(regenerateSkillSchema), handle(async (req, res) => {
  const { userId, jobTitle, skillId } = req.body;
  res.json({ questions: await regenerateCompetency({ userId, jobTitle, skillId }) });
}));

// 5. Guardar una versión nueva o editar la vigente sin responder
router.post('/save-exam', handle(async (req, res) => {
  const actor = await resolveLmsIdentity(req.auth);
  res.json({ success: true, ...(await saveDefinitiveExam({ ...req.body, createdBy: actor?.id ?? null })) });
}));

// 6. Listar una ficha por persona, con su historial de versiones
router.get('/exams', handle(async (req, res) => res.json(await getAllExams())));

// 7. Detalle de una versión, con las respuestas de la persona
router.get('/exams/:id', handle(async (req, res) => res.json(await getExamDetail(examId(req)))));

// 8. Informe PDF de una versión
router.get('/exams/:id/report', handle(async (req, res) => {
  const { filename, pdf } = await getExamReport(examId(req));
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(pdf);
}));

// 8b. Contexto completo del trabajador y su empresa para la ficha de solo lectura
router.get('/targets/:userId/context', handle(async (req, res) => res.json(await getTargetContext(targetUserId(req)))));

// 9. Eliminar solo la versión seleccionada
router.delete('/exams/:id', requireClarityAdmin, handle(async (req, res) => {
  const deleted = await deleteExamVersion(examId(req));
  res.json({ success: true, ...deleted, message: `Versión ${deleted.version} eliminada.` });
}));

export default router;
