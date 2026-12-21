import { getClarityOrganizationId, getWorkosClient } from '../config/workos.js';
import { requireAuth } from './requireAuth.js';

/**
 * Caché de membresías en la Organization interna.
 *
 * Es el port de `unstable_cache(..., { revalidate: 60 })` de
 * ClarityAuth/lib/admin.ts, que no existe fuera de Next.js. Sin esto, cada
 * request al módulo Developer dispara una llamada a WorkOS para confirmar
 * algo que casi nunca cambia durante una sesión.
 *
 * Mismo tradeoff consciente que allá: si a alguien le revocan el acceso,
 * puede tardar hasta 60s en perderlo. Aceptable mientras no haya auditoría
 * avanzada; si eso cambia, bajar el TTL o invalidar desde donde se gestionan
 * las membresías del equipo interno.
 *
 * Vive en memoria del proceso: con más de una instancia de Express cada una
 * tendrá su propia copia, lo cual es correcto (son cachés independientes de
 * 60s), no un bug de coherencia.
 */
const MEMBERSHIP_TTL_MS = 60_000;
const membershipCache = new Map();

/** Rol (`admin` | `member` | null) de la persona en la Organization interna de Clarity. */
export async function getClarityRole(userId) {
  const membership = await getClarityMembership(userId);
  return membership?.role?.slug ?? null;
}

export function invalidateAdminMembership(userId) {
  if (userId) membershipCache.delete(userId);
  else membershipCache.clear();
}

async function getClarityMembership(userId) {
  const cached = membershipCache.get(userId);
  if (cached && Date.now() - cached.at < MEMBERSHIP_TTL_MS) {
    return cached.membership;
  }

  const memberships = await getWorkosClient().userManagement.listOrganizationMemberships({
    userId,
    organizationId: getClarityOrganizationId(),
    statuses: ['active'],
  });
  const membership = memberships.data[0] ?? null;

  membershipCache.set(userId, { membership, at: Date.now() });
  return membership;
}

/**
 * Exige sesión válida **y** membresía activa en la Organization interna de
 * Clarity Learning. Esa membresía —no un claim de la cookie ni una lista
 * paralela de correos— es lo que autoriza el acceso al módulo Developer.
 *
 * 403 (no 401) cuando hay sesión pero no membresía: el usuario está
 * autenticado, simplemente no es del equipo. El frontend usa esa diferencia
 * para mandarlo a su propio dashboard en vez de al login.
 */
export function requireAdmin(req, res, next) {
  requireAuth(req, res, async () => {
    try {
      if (req.auth.kind !== 'workos') {
        return res.status(403).json({ error: 'No autorizado' });
      }

      const membership = await getClarityMembership(req.auth.userId);
      if (!membership) {
        return res.status(403).json({ error: 'No autorizado' });
      }
      req.auth.clarityRole = membership.role?.slug ?? null;
      next();
    } catch (error) {
      console.error('[auth] Error al verificar la membresía de admin:', error);
      res.status(503).json({ error: 'No se pudo verificar la autorización' });
    }
  });
}

/**
 * Acciones que destruyen datos o quitan acceso (borrar empresas, cuentas, administradores, exámenes,
 * plantillas): solo el rol `admin` del equipo de Clarity. Un `member` entra al panel y edita, pero no borra.
 * Va DESPUÉS de `requireAdmin`, que es quien deja `clarityRole`.
 */
export function requireClarityAdmin(req, res, next) {
  if (req.auth?.clarityRole === 'admin') return next();
  return res.status(403).json({ ok: false, error: 'Esta acción solo la puede hacer un administrador de Clarity.' });
}
