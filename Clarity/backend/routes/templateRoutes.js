import { safeRouter } from '../utils/asyncRoute.js';
import { validateBody } from '../middleware/validateBody.js';
import { describeEmails, previewCatalogEmail, requireCatalogEntry, sendCatalogTestEmail, validateEmailTexts } from '../services/email/emailCatalog.js';
import { deleteEmailOverride, loadEmailOverrides, saveEmailOverride } from '../services/email/emailOverrides.js';
import { sendRouteError } from '../utils/httpErrors.js';
import { emailDraftSchema, emailTextsSchema, testEmailSchema } from '../validations/emailTemplate.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';

const router = safeRouter();

// Si no se pueden leer los textos editados, los correos se muestran con sus textos originales.
const readOverrides = async () => {
  try {
    return await loadEmailOverrides();
  } catch (error) {
    console.warn('[templates] No se pudieron leer los textos editados:', error.message ?? error);
    return {};
  }
};

const describeOne = async (id) => describeEmails({ overrides: await readOverrides() }).find((email) => email.id === id);

// GET /api/templates — los correos que la app envía de verdad, con sus textos editables y su vista previa.
router.get('/', async (req, res) => {
  res.json(describeEmails({ overrides: await readOverrides() }));
});

// POST /api/templates/:id/preview — cómo se vería el correo con un borrador, sin guardarlo.
router.post('/:id/preview', validateBody(emailDraftSchema), (req, res) => {
  try {
    res.json(previewCatalogEmail(req.params.id, req.body));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos generar la vista previa.');
  }
});

// PUT /api/templates/:id — guarda el asunto, el título y los mensajes de un correo (solo lo que difiere del original).
router.put('/:id', validateBody(emailTextsSchema), async (req, res) => {
  try {
    requireCatalogEntry(req.params.id);
    const texts = validateEmailTexts(req.params.id, req.body);
    await saveEmailOverride(req.params.id, texts, req.identity?.id);
    res.json(await describeOne(req.params.id));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos guardar el correo.');
  }
});

// DELETE /api/templates/:id — vuelve al texto original.
router.delete('/:id', requireClarityAdmin, async (req, res) => {
  try {
    requireCatalogEntry(req.params.id);
    await deleteEmailOverride(req.params.id);
    res.json(await describeOne(req.params.id));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos restaurar el correo.');
  }
});

// POST /api/templates/test — envía un correo del catálogo, con datos de ejemplo y sus textos actuales, a una dirección.
router.post('/test', validateBody(testEmailSchema), async (req, res) => {
  try {
    const { email, templateId, texts } = req.body;
    const result = await sendCatalogTestEmail({ id: templateId, to: email, texts }, { overrides: await readOverrides() });
    res.json({ message: 'Correo de prueba enviado con éxito.', result });
  } catch (error) {
    sendRouteError(res, error, 'No pudimos enviar el correo de prueba.');
  }
});

export default router;
