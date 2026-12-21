import { safeRouter } from '../utils/asyncRoute.js';
import { sendRouteError } from '../utils/httpErrors.js';
import { getDashboardMetrics } from '../services/dashboardService.js';

const router = safeRouter();

// GET /api/dashboard/metrics
router.get('/metrics', async (req, res) => {
  try {
    const metrics = await getDashboardMetrics();
    res.json(metrics);
  } catch (error) {
    sendRouteError(res, error, 'No pudimos cargar las métricas.');
  }
});

export default router;
