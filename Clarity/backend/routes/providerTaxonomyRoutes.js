import { safeRouter } from '../utils/asyncRoute.js';

import { getTaxonomy } from '../services/taxonomyService.js';

// Se monta detrás de `requireProvider`. Solo lectura: el catálogo de
// categorías y habilidades lo administra el equipo de Clarity (`/api/taxonomy`),
// el proveedor únicamente lo consulta para clasificar sus cursos.
const router = safeRouter();

router.get('/', async (req, res) => {
  try {
    res.json(await getTaxonomy());
  } catch (error) {
    console.error('[provider-taxonomy]', error);
    res.status(500).json({ error: 'No pudimos consultar las habilidades.' });
  }
});

export default router;
