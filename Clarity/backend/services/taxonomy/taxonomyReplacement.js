import { supabase } from '../../config/supabase.js';
import { HttpError } from '../../utils/httpErrors.js';
import { normalizeCompetency } from '../challenges/dailyChallenges.js';
import { getTaxonomy } from '../taxonomyService.js';
import { challengeCompetencies, taxonomyDbError } from './taxonomyGuards.js';

/**
 * Cargar o reemplazar la taxonomía completa con la lista final de un archivo.
 *
 * El plan (preview) dice qué pasa con cada habilidad actual: sigue (mismo nombre sin importar
 * mayúsculas ni espacios; conserva su id y todo lo suyo), sale sin uso (se borra) o sale y se usa
 * (hay que decidir a cuál de la lista final pasa lo suyo, o quitarla "sin reemplazo"). Aplicar lo
 * hace la base en una sola transacción (replace_skill_taxonomy) y vuelve a comprobarlo
 * todo ahí: si algo cambió mientras se revisaba el plan, no se aplica nada.
 */

const ACTIVE_JOB_STATUSES = ['queued', 'running', 'waiting_quota', 'retrying', 'held'];
const keyOf = name => String(name ?? '').trim().toLowerCase();
const USAGE_FIELDS = ['courses', 'bank_questions', 'banks', 'exam_questions', 'exams', 'people', 'needs', 'open_needs', 'job_titles', 'goals'];

/** Lista final limpia; una habilidad repetida (sin importar mayúsculas ni espacios) es un error. */
function finalItems(items) {
  const seen = new Map();
  return items.map(raw => {
    const item = { skill: raw.skill.trim(), category: raw.category.trim(), subcategory: raw.subcategory.trim(), description: (raw.description ?? '').trim() };
    const key = keyOf(item.skill);
    if (seen.has(key)) throw new HttpError(400, `"${item.skill}" está repetida en la lista.`);
    seen.set(key, item);
    return item;
  });
}

/**
 * Plan de reemplazo, sin tocar nada.
 * @param {{ current: object[], usage: object[], items: object[], challenges?: Map, generationActive?: boolean }} input
 */
export function buildReplacementPlan({ current, usage, items, challenges = challengeCompetencies(), generationActive = false }) {
  const final = finalItems(items);
  const finalByKey = new Map(final.map(item => [keyOf(item.skill), item]));
  const finalByLooseKey = new Map(final.map(item => [normalizeCompetency(item.skill), item]));
  const usageById = new Map(usage.map(row => [row.skill_id, row]));
  const currentKeys = new Set(current.map(item => keyOf(item.skill)));

  const kept = [], removed = [], decisions = [];
  for (const item of current) {
    const next = finalByKey.get(keyOf(item.skill));
    if (next) {
      kept.push({ id: item.id, skill: next.skill, previous: next.skill === item.skill ? null : item.skill,
        moved: next.category !== item.category || next.subcategory !== item.subcategory });
      continue;
    }
    const row = usageById.get(item.id);
    if (!row?.used) {
      removed.push({ id: item.id, skill: item.skill });
      continue;
    }
    // Sugerencia solo si es el mismo nombre salvo tildes o espacios: cualquier otra la elige la persona.
    decisions.push({ id: item.id, skill: item.skill, category: item.category, subcategory: item.subcategory,
      usage: Object.fromEntries(USAGE_FIELDS.map(field => [field, Number(row[field]) || 0])),
      suggestion: finalByLooseKey.get(normalizeCompetency(item.skill))?.skill ?? null });
  }

  const finalLooseKeys = new Set(finalByLooseKey.keys());
  const challengeConflicts = [...challenges.entries()]
    .filter(([key]) => !finalLooseKeys.has(key))
    .map(([, group]) => ({ competency: group.competency, titles: group.titles }));

  return {
    mode: current.length ? 'replace' : 'load',
    summary: { final: final.length, kept: kept.length, created: final.length - kept.length, removed: removed.length, toDecide: decisions.length },
    created: final.filter(item => !currentKeys.has(keyOf(item.skill))).map(({ skill, category, subcategory }) => ({ skill, category, subcategory })),
    kept,
    removed,
    decisions,
    challengeConflicts,
    generationActive,
    canApply: !generationActive && challengeConflicts.length === 0,
  };
}

async function loadPlanInputs(db) {
  const [current, usage, jobs] = await Promise.all([
    getTaxonomy(db),
    db.rpc('skill_usage'),
    db.from('diagnostic_generation_jobs').select('id', { count: 'exact', head: true }).in('status', ACTIVE_JOB_STATUSES),
  ]);
  if (usage.error) throw usage.error;
  if (jobs.error) throw jobs.error;
  return { current, usage: usage.data ?? [], generationActive: (jobs.count ?? 0) > 0 };
}

export async function previewTaxonomyReplacement(items, db = supabase) {
  return buildReplacementPlan({ ...(await loadPlanInputs(db)), items });
}

/**
 * Aplica la lista final. `decisions` = { [id de la habilidad que sale]: nombre en la lista final | null }.
 * Se rehace el plan con los datos de este momento y se exige una decisión para cada habilidad usada.
 */
export async function applyTaxonomyReplacement(items, decisions, db = supabase) {
  const plan = buildReplacementPlan({ ...(await loadPlanInputs(db)), items });
  if (plan.generationActive) throw taxonomyDbError(new Error('TAXONOMY_GENERATION_ACTIVE'));
  if (plan.challengeConflicts.length) {
    const names = plan.challengeConflicts.map(conflict => `"${conflict.competency}"`).join(', ');
    throw new HttpError(409, `La lista final no tiene ${names}, que usan los desafíos. Agrégalas o cambia primero los desafíos (por PR).`);
  }
  const pending = plan.decisions.filter(decision => !Object.hasOwn(decisions, decision.id));
  if (pending.length) throw new HttpError(409, `Falta decidir qué pasa con "${pending[0].skill}". Vuelve a revisar el plan.`);

  const { data, error } = await db.rpc('replace_skill_taxonomy', { p_items: finalItems(items), p_decisions: decisions });
  if (error) throw taxonomyDbError(error);
  return data;
}
