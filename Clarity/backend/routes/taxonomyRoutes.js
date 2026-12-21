import { safeRouter } from '../utils/asyncRoute.js';
import { validateBody } from '../middleware/validateBody.js';
import { sendRouteError } from '../utils/httpErrors.js';
import {
  bulkDeleteTaxonomySchema,
  taxonomyItemSchema,
  taxonomyReplaceApplySchema,
  taxonomyReplacePreviewSchema,
} from '../validations/taxonomy.js';
import { getTaxonomy, createTaxonomyItem, updateTaxonomyItem, deleteTaxonomyItems } from '../services/taxonomyService.js';
import { applyTaxonomyReplacement, previewTaxonomyReplacement } from '../services/taxonomy/taxonomyReplacement.js';
import { requireClarityAdmin } from '../middleware/requireAdmin.js';

const router = safeRouter();

// GET /api/taxonomy
router.get('/', async (req, res) => {
  try {
    res.json(await getTaxonomy());
  } catch (error) {
    sendRouteError(res, error, 'Error al consultar la taxonomía en Supabase');
  }
});

// POST /api/taxonomy (Crear uno)
router.post('/', validateBody(taxonomyItemSchema), async (req, res) => {
  try {
    const newItem = await createTaxonomyItem(req.body);
    res.status(201).json(newItem);
  } catch (error) {
    sendRouteError(res, error, 'Error al crear la habilidad en Supabase');
  }
});

// POST /api/taxonomy/replace/preview — qué pasaría con cada habilidad al cargar la lista final (no cambia nada)
router.post('/replace/preview', validateBody(taxonomyReplacePreviewSchema), async (req, res) => {
  try {
    res.json(await previewTaxonomyReplacement(req.body.items));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos revisar la lista.');
  }
});

// POST /api/taxonomy/replace — carga la lista final en un solo paso (todo o nada)
router.post('/replace', requireClarityAdmin, validateBody(taxonomyReplaceApplySchema), async (req, res) => {
  try {
    res.json(await applyTaxonomyReplacement(req.body.items, req.body.decisions));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos cargar la taxonomía. No se cambió nada.');
  }
});

// PUT /api/taxonomy/:id (Editar)
router.put('/:id', validateBody(taxonomyItemSchema), async (req, res) => {
  try {
    res.json(await updateTaxonomyItem(req.params.id, req.body));
  } catch (error) {
    sendRouteError(res, error, 'Error al actualizar en Supabase');
  }
});

// DELETE /api/taxonomy/:id (Eliminar una que nadie usa)
router.delete('/:id', requireClarityAdmin, async (req, res) => {
  try {
    await deleteTaxonomyItems([req.params.id]);
    res.json({ success: true, message: 'Habilidad eliminada exitosamente' });
  } catch (error) {
    sendRouteError(res, error, 'No pudimos eliminar la habilidad.');
  }
});

// POST /api/taxonomy/bulk-delete (Eliminar varias que nadie usa: todas o ninguna)
router.post('/bulk-delete', requireClarityAdmin, validateBody(bulkDeleteTaxonomySchema), async (req, res) => {
  try {
    res.json(await deleteTaxonomyItems(req.body.ids));
  } catch (error) {
    sendRouteError(res, error, 'No pudimos eliminar los registros.');
  }
});

export default router;
