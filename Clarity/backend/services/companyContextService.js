import { supabase } from '../config/supabase.js';
import { createTtlCache } from '../utils/ttlCache.js';
import { generateCompanyProfile } from './gemini/companyProfile.js';
import { listCompanyInvitations, listCompanyMembers } from './invitationService.js';
import { listCompanyPositions } from './positionService.js';
import { buildCompanyBrief } from './diagnostic/companyBrief.js';
import { findCompanyId } from './companies/companyLookup.js';

/**
 * Contexto de empresa (objetivos, equipo, cultura), guardado en `company_profiles`.
 * - `answers`: por pregunta, `original` (lo que escribió la persona) y `final`
 *   (la versión redactada, o igual a la original). Lo que se muestra y alimenta
 *   a los cursos es siempre `final`.
 * - `profile`: ficha estructurada (objetivos, equipo, herramientas…) extraída de
 *   los `final` en el servidor. null mientras no se haya podido generar.
 */

async function readContext(organizationId) {
  const { data, error } = await supabase
    .from('company_profiles')
    .select('company_id, answers, profile, details, completed_at, updated_at, completed_by_user:users!company_profiles_completed_by_fkey(email), companies!inner(workos_organization_id)')
    .eq('companies.workos_organization_id', organizationId)
    .maybeSingle();

  if (error) {
    console.error('No se pudo leer el contexto de la empresa:', error);
    throw error;
  }
  if (!data) return null;
  return {
    companyId: data.company_id,
    answers: data.answers ?? {},
    profile: data.profile ?? null,
    details: data.details ?? {},
    completedByEmail: data.completed_by_user?.email ?? null,
    completedAt: data.completed_at,
    updatedAt: data.updated_at,
  };
}

// 30s: /me se consulta seguido y solo necesita saber si ya está completo.
const contextCache = createTtlCache(readContext, 30_000);

export function getCompanyContext(organizationId) {
  return contextCache.get(organizationId);
}

/** Resumen saneado del contexto de la empresa de una persona: es lo único de la empresa que llega a la IA del examen. */
export async function loadCompanyBrief(user) {
  return buildCompanyBrief(user?.workos_organization_id ? await getCompanyContext(user.workos_organization_id) : null);
}

export async function isCompanyContextCompleted(organizationId) {
  try {
    const context = await getCompanyContext(organizationId);
    return Boolean(context?.completedAt);
  } catch {
    // Si falla la lectura no encerramos al admin en el cuestionario.
    return true;
  }
}

/**
 * Cifras reales de la empresa (no dependen de la IA): personas con acceso,
 * cargos definidos e invitaciones pendientes. null si no se pudieron leer.
 */
export async function getCompanyOverview(organizationId) {
  try {
    const [members, invitations, positions] = await Promise.all([
      listCompanyMembers(organizationId),
      listCompanyInvitations(organizationId),
      listCompanyPositions(organizationId),
    ]);
    return {
      members: members.filter((member) => member.status === 'active').length,
      pendingInvitations: invitations.filter((invitation) => invitation.status === 'pending').length,
      positions: positions.length,
    };
  } catch (error) {
    console.error('No se pudo calcular el resumen de la empresa:', error);
    return null;
  }
}

/** Solo las versiones finales, en orden fijo: base para saber si el perfil sigue vigente. */
const finalsOf = (answers) => JSON.stringify(Object.keys(answers ?? {}).sort().map((key) => answers[key]?.final ?? null));

/** Genera el perfil desde las respuestas guardadas y lo guarda. Devuelve true si quedó guardado. */
async function generateAndStoreProfile(organizationId, answers) {
  const result = await generateCompanyProfile(answers).catch((error) => {
    console.error('No se pudo generar el perfil de la empresa:', error);
    return { ok: false };
  });
  if (!result.ok) return false;

  const { error } = await supabase
    .from('company_profiles')
    .update({ profile: result.profile, profile_generated_at: new Date().toISOString() })
    .eq('company_id', await findCompanyId(organizationId));
  if (error) {
    console.error('No se pudo guardar el perfil de la empresa:', error);
    return false;
  }
  contextCache.invalidate(organizationId);
  return true;
}

// Reintentos en segundo plano cuando el perfil falta (p. ej. la IA no estaba disponible al guardar).
const PROFILE_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
const lastProfileAttempt = new Map();
const profileInFlight = new Set();

/**
 * Si la empresa ya respondió pero no tiene perfil, lo intenta generar en
 * segundo plano (sin bloquear la respuesta). Como máximo una vez cada 10 min.
 */
export function ensureCompanyProfile(organizationId, context) {
  if (!context?.completedAt || context.profile || profileInFlight.has(organizationId)) return;
  if (Date.now() - (lastProfileAttempt.get(organizationId) ?? 0) < PROFILE_RETRY_COOLDOWN_MS) return;

  lastProfileAttempt.set(organizationId, Date.now());
  profileInFlight.add(organizationId);
  generateAndStoreProfile(organizationId, context.answers).finally(() => profileInFlight.delete(organizationId));
}

/** Guarda (mezclando) los datos confirmados a mano; un valor vacío borra ese dato. */
export async function saveCompanyDetails(organizationId, changes) {
  const existing = await readContext(organizationId).catch(() => null);
  if (!existing) return { ok: false, error: 'Primero completa el cuestionario de la empresa.' };

  const merged = Object.fromEntries(Object.entries({ ...existing.details, ...changes }).filter(([, value]) => value));
  const { error } = await supabase
    .from('company_profiles')
    .update({ details: merged })
    .eq('company_id', existing.companyId);

  if (error) {
    console.error('No se pudieron guardar los datos de la empresa:', error);
    return { ok: false, error: 'No pudimos guardar el dato. Inténtalo nuevamente.' };
  }

  contextCache.invalidate(organizationId);
  return { ok: true, data: merged };
}

/** `completedById`: quien responde (users.id); se conserva el de la primera vez. */
export async function saveCompanyContext(organizationId, { answers }, completedById) {
  const now = new Date().toISOString();
  const existing = await readContext(organizationId).catch(() => null);
  const finalsChanged = !existing || finalsOf(existing.answers) !== finalsOf(answers);
  const companyId = existing?.companyId ?? await findCompanyId(organizationId);
  if (!companyId) return { ok: false, error: 'La empresa ya no está disponible.' };

  const { error } = await supabase
    .from('company_profiles')
    .upsert(
      {
        company_id: companyId,
        answers,
        // Un perfil de respuestas anteriores no sirve: se descarta y se vuelve a generar.
        ...(finalsChanged ? { profile: null, profile_generated_at: null } : {}),
        ...(existing?.completedAt ? {} : { completed_by: completedById ?? null, completed_at: now }),
        updated_at: now,
      },
      { onConflict: 'company_id' }
    );

  if (error) {
    console.error('No se pudo guardar el contexto de la empresa:', error);
    return { ok: false, error: 'No pudimos guardar la información. Inténtalo nuevamente.' };
  }

  contextCache.invalidate(organizationId);
  if (finalsChanged) {
    lastProfileAttempt.set(organizationId, Date.now());
    await generateAndStoreProfile(organizationId, answers);
  }
  return { ok: true, data: undefined };
}
