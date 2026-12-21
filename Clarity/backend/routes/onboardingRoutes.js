import { safeRouter } from '../utils/asyncRoute.js';

import { getCachedOrganizations } from '../config/workos.js';
import { attachAuth, requireAuth } from '../middleware/requireAuth.js';
import { sendCargoConflictEmail } from '../services/cargoConflictEmailService.js';
import { getCompany } from '../services/companyAdminService.js';
import { resolveLmsIdentity } from '../services/identityService.js';
import { confirmOnboardingCargo, saveOnboardingName } from '../services/onboardingService.js';
import { listCompanyPositions } from '../services/positionService.js';
import { notifyingWriteLimiter } from '../middleware/rateLimits.js';
import { routeHandler, sendStatusError } from '../utils/routeHandler.js';

// Identidad de la sesión y pasos posteriores a la invitación (nombre, cargo, conflicto de cargo).
// Se monta en /api/auth junto a authRoutes.
const router = safeRouter();
const handle = routeHandler((res, error) => sendStatusError(res, error, { label: 'onboarding', fallback: 'No pudimos completar la operación. Inténtalo nuevamente.' }));

/**
 * Identidad del request. Devuelve 200 con `{ authenticated: false }` en vez
 * de 401 cuando no hay sesión: para el frontend "todavía no sé quién sos" es
 * una respuesta válida, no un error que haya que loguear en consola.
 */
router.get('/me', attachAuth, async (req, res) => {
  if (!req.auth) {
    return res.json({ authenticated: false, user: null });
  }
  try {
    const user = await resolveLmsIdentity(req.auth);
    // `null` = se autenticó de verdad contra WorkOS/Google, pero nunca
    // aceptó ninguna invitación real: no tiene ningún acceso que darle, así
    // que para el resto de la app es como si no hubiera sesión.
    if (!user) return res.json({ authenticated: false, user: null });
    res.json({ authenticated: true, user });
  } catch (error) {
    console.error('[auth] Error resolviendo la identidad:', error);
    res.status(500).json({ error: 'No se pudo resolver la identidad' });
  }
});

/**
 * Guarda el nombre que la persona confirma en /onboarding (ver
 * linkLmsUser: una cuenta nueva arranca con `onboarding_completed: false`
 * y el nombre que haya puesto quien la invitó, o el correo si no había
 * nada). No es una edición de perfil de uso general — solo cierra ese
 * primer paso, por eso vive acá y no en un endpoint de "actualizar mi
 * cuenta" aparte.
 */
router.post('/onboarding', requireAuth, handle(async (req) => {
  await saveOnboardingName(await resolveLmsIdentity(req.auth), req.auth, req.body);
  return { success: true };
}));

/** Catálogo de cargos de la propia empresa — para el paso de cargo en /onboarding. */
router.get('/onboarding/positions', requireAuth, handle(async (req) => {
  const identity = await resolveLmsIdentity(req.auth);
  return identity?.companyOrganizationId ? listCompanyPositions(identity.companyOrganizationId) : [];
}));

/**
 * Guarda el cargo que la persona confirma en /onboarding y lo compara
 * contra el que registró la empresa al invitarla (`company_roster.position_id`,
 * el mismo dato que ve el admin en el formulario de invitar — ver
 * invitationService.js/bulkInvitationService.js). Si coincide, queda
 * `confirmed` y entra normal; si no, `mismatch` y `ProtectedRoute` la
 * manda a /cargo-conflict en vez de a su panel hasta que alguien lo
 * resuelva (ver cargoConflictEmailService.js).
 */
router.post('/onboarding/cargo', requireAuth, handle(async (req) => confirmOnboardingCargo(await resolveLmsIdentity(req.auth), req.body)));

/**
 * "¿Creés que es un error?" en la pantalla de conflicto de cargo — la
 * persona ya confirmó que quiere avisar (paso de confirmación en el
 * frontend, para evitar falsas alarmas). Manda un solo correo a la empresa
 * y a Clarity; la resolución real pasa por fuera del sistema (ver
 * cargoConflictEmailService.js).
 */
router.post('/cargo-conflict/notify', requireAuth, notifyingWriteLimiter, async (req, res) => {
  const identity = await resolveLmsIdentity(req.auth);
  if (identity?.cargoStatus !== 'mismatch') {
    return res.status(400).json({ error: 'No hay ningún conflicto de cargo pendiente en esta cuenta.' });
  }

  try {
    const organizations = await getCachedOrganizations();
    const company = organizations.find((org) => org.id === identity.companyOrganizationId);
    const companyDetail = identity.companyOrganizationId ? await getCompany(identity.companyOrganizationId) : null;

    await sendCargoConflictEmail({
      employeeName: identity.full_name,
      employeeEmail: identity.email,
      companyName: company?.name ?? identity.company ?? 'su empresa',
      employeeCargo: identity.employeeSelectedCargo ?? '—',
      registeredCargo: identity.cargo ?? '—',
      adminEmail: companyDetail?.adminEmail,
    });
    res.json({ success: true });
  } catch (error) {
    console.error('[auth] No se pudo enviar el aviso de conflicto de cargo:', error);
    res.status(500).json({ error: 'No pudimos enviar el aviso. Inténtalo nuevamente.' });
  }
});

export default router;
