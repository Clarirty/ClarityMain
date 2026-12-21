import { safeRouter } from '../utils/asyncRoute.js';

import { rewriteFormalObjective } from '../services/gemini/rewriteFormal.js';
import { ensureCompanyProfile, getCompanyContext, getCompanyOverview, saveCompanyContext, saveCompanyDetails } from '../services/companyContextService.js';
import { COLOMBIA_CITIES } from '../data/colombiaCities.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { sendError, sendOk, zodFieldErrors } from '../utils/actionResult.js';
import { CONTEXT_QUESTIONS, FILLER_MESSAGE, companyDetailsSchema, looksLikeFiller, rewriteSchema, saveContextSchema } from '../validations/companyContext.js';
import { createSlidingLimit } from '../utils/slidingWindowLimit.js';

const router = safeRouter();

/**
 * Contexto de la empresa del propio responsable. El `requireAuth` va en
 * index.js; acá además se exige ser Admin de una empresa — la empresa sale de
 * la sesión, nunca del body, así que nadie toca el contexto de otra.
 */
async function requireCompanyAdmin(req, res, next) {
  try {
    const identity = await resolveLmsIdentity(req.auth);
    if (identity?.role !== 'Admin' || !identity.companyOrganizationId) {
      return sendError(res, 403, 'Solo el administrador de la empresa puede hacer esto.');
    }
    req.companyIdentity = identity;
    next();
  } catch (error) {
    console.error('[company-context] No se pudo resolver la identidad:', error);
    sendError(res, 503, 'No se pudo verificar el acceso.');
  }
}

// Qué se le dice a quien escribe según por qué falló la IA (nunca el detalle técnico).
const REWRITE_ERRORS = {
  insufficient: [422, FILLER_MESSAGE],
  not_configured: [503, 'La mejora con IA no está configurada todavía. Avísale a Clarity; mientras tanto puedes continuar con tu texto.'],
  quota: [503, 'La mejora con IA alcanzó su límite de uso por ahora. Inténtalo en unos minutos o continúa con tu texto.'],
  timeout: [504, 'La IA tardó demasiado en responder. Inténtalo de nuevo o continúa con tu texto.'],
  invalid_output: [502, 'La IA devolvió una respuesta que no pudimos usar. Inténtalo de nuevo o continúa con tu texto.'],
  unavailable: [503, 'La mejora con IA no está disponible en este momento. Puedes continuar con tu texto original.'],
};

// Tope por persona para no regalar llamadas a Gemini: 20 reescrituras / 10 min.
const rewriteLimit = createSlidingLimit(20, 10 * 60 * 1000);

// GET /api/company-context
router.get('/', requireCompanyAdmin, async (req, res) => {
  try {
    const organizationId = req.companyIdentity.companyOrganizationId;
    const [context, overview] = await Promise.all([getCompanyContext(organizationId), getCompanyOverview(organizationId)]);
    ensureCompanyProfile(organizationId, context);
    res.json({ ok: true, data: context && { ...context, overview } });
  } catch {
    sendError(res, 500, 'No pudimos cargar la información de la empresa.');
  }
});

// POST /api/company-context/rewrite  { questionKey, text }
router.post('/rewrite', requireCompanyAdmin, async (req, res) => {
  const parsed = rewriteSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa tu respuesta e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  const question = CONTEXT_QUESTIONS.find((q) => q.key === parsed.data.questionKey);
  if (parsed.data.text.length < question.min) {
    return sendError(res, 400, `Escribe al menos ${question.min} caracteres antes de continuar.`);
  }

  // Relleno obvio: se rechaza igual aunque la IA no esté disponible.
  if (looksLikeFiller(parsed.data.text)) {
    return sendError(res, 422, FILLER_MESSAGE);
  }

  if (!rewriteLimit.allow(req.companyIdentity.email ?? req.companyIdentity.id)) {
    return sendError(res, 429, 'Has usado la mejora con IA muchas veces seguidas. Espera unos minutos e inténtalo de nuevo.');
  }

  const result = await rewriteFormalObjective(parsed.data.text, { question: question.label, guidance: question.guidance });
  if (!result.ok) {
    const [status, message] = REWRITE_ERRORS[result.reason] ?? REWRITE_ERRORS.unavailable;
    return sendError(res, status, message);
  }
  sendOk(res, { text: result.text });
});

// PUT /api/company-context  { answers: { [key]: { original, final, aiRewritten } } }
router.put('/', requireCompanyAdmin, async (req, res) => {
  const parsed = saveContextSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa la información e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  const result = await saveCompanyContext(req.companyIdentity.companyOrganizationId, parsed.data, req.companyIdentity.id);
  if (!result.ok) return sendError(res, 500, result.error);
  sendOk(res, result.data);
});

// GET /api/company-context/cities — lista completa de ciudades de Colombia (unos 8 KB); el buscador filtra en el navegador
router.get('/cities', requireCompanyAdmin, (req, res) => {
  sendOk(res, COLOMBIA_CITIES);
});

// PATCH /api/company-context/details  { industry?, location? } — datos que la empresa confirma a mano
router.patch('/details', requireCompanyAdmin, async (req, res) => {
  const parsed = companyDetailsSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Revisa el dato e inténtalo nuevamente.', zodFieldErrors(parsed.error));
  }

  const result = await saveCompanyDetails(req.companyIdentity.companyOrganizationId, parsed.data);
  if (!result.ok) return sendError(res, 422, result.error);
  sendOk(res, result.data);
});

export default router;
