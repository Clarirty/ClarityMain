import { resolveLmsIdentity } from '../services/identityService.js';
import { getWorkosClient } from '../config/workos.js';
import { getClarityRole } from './requireAdmin.js';

export async function requireCourseManager(req, res, next) {
  try {
    // Solo sesiones de WorkOS: una cookie heredada (kind=password) nunca da acceso.
    if (req.auth?.kind !== 'workos') return res.status(403).json({ error: 'No tienes acceso a la gestión de cursos.' });
    const actor = await resolveLmsIdentity(req.auth);
    if (!actor || !['Developer', 'Admin'].includes(actor.role) || actor.accountStatus !== 'active') {
      return res.status(403).json({ error: 'No tienes acceso a la gestión de cursos.' });
    }
    if (!actor.id) return res.status(503).json({ error: 'No pudimos vincular tu cuenta de Clarity. Reintenta o contacta al equipo.', code: 'TEAM_PROFILE_MISSING' });
    if (actor.role === 'Admin' && !actor.company_id) {
      return res.status(403).json({ error: 'Tu cuenta necesita una empresa vinculada para gestionar cursos.' });
    }
    if (req.auth.kind === 'workos' && actor.role === 'Developer' && !actor.isClarityTeam) {
      return res.status(403).json({ error: 'Tu acceso al equipo de Clarity ya no está activo.' });
    }
    if (actor.role === 'Developer') req.auth.clarityRole = await getClarityRole(req.auth.userId);
    if (req.auth.kind === 'workos' && actor.role === 'Admin') {
      if (!actor.companyOrganizationId) return res.status(403).json({ error: 'Tu empresa necesita estar vinculada para gestionar cursos.' });
      const memberships = await getWorkosClient().userManagement.listOrganizationMemberships({
        userId: req.auth.userId, organizationId: actor.companyOrganizationId, statuses: ['active'],
      });
      if (!memberships.data.some(membership => membership.role?.slug === 'admin')) {
        return res.status(403).json({ error: 'Necesitas ser administrador activo de tu empresa para gestionar cursos.' });
      }
    }
    req.courseActor = actor;
    next();
  } catch (error) {
    next(error);
  }
}
