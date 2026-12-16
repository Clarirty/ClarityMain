import { supabase } from '../config/supabase.js';
import { getCompanyContext, loadCompanyBrief } from './companyContextService.js';
import { resolveJobSkillsWithGemini } from './gemini/geminiAdapter.js';
import { createLaboratoryExamService } from './diagnostic/laboratoryExamService.js';
import { createSupabaseDiagnosticRepository } from './diagnostic/diagnosticRepository.js';
import { MAX_SKILLS_PER_EXAM, capSkillSelection } from './diagnostic/skillSelection.js';
import { localSkillMatchByCategory, groupByCategory } from './laboratorio/skillMatcher.js';

/**
 * Servicio Orquestador del Módulo Laboratorio
 * Maneja las operaciones de Base de Datos Supabase (diagnostic_exams, job_title_skills).
 */

const MIN_SKILLS_PER_CATEGORY = 2;
const MAX_SKILLS_PER_CATEGORY = 4;
// Una habilidad como la usa el laboratorio: su nombre va en `skill`.
const SKILL_ROW = 'id, skill:name, description, subcategory_id, created_at, updated_at';

/**
 * Obtener taxonomía disponible con jerarquía de categorías
 */
async function fetchAvailableSkillsWithCategory() {
  try {
    const { data, error } = await supabase
      .from('skills')
      .select(`
        id, skill:name, description, subcategory_id,
        skill_subcategories (
          id, name, skill_categories ( id, name )
        )
      `);

    if (error || !data) throw error || new Error("No data returned");

    return data.map(s => ({
      id: s.id,
      skill: s.skill,
      description: s.description,
      subcategoryId: s.subcategory_id || s.skill_subcategories?.id || 'sin-subcat',
      subcategoryName: s.skill_subcategories?.name || 'General',
      categoryName: s.skill_subcategories?.skill_categories?.name || 'General',
      categoryId: s.skill_subcategories?.skill_categories?.id || null
    }));
  } catch {
    const { data: fallbackData } = await supabase.from('skills').select(SKILL_ROW);
    return (fallbackData || []).map(s => ({
      id: s.id,
      skill: s.skill,
      description: s.description,
      subcategoryId: s.subcategory_id || 'sin-subcat',
      subcategoryName: 'General',
      categoryName: 'General',
      categoryId: null
    }));
  }
}

/**
 * Garantiza cobertura de las 5 categorías para la selección final de habilidades
 */
async function ensureFullCategoryCoverage(jobTitle, availableSkills, selectedIds = []) {
  const selectedMap = new Map();
  availableSkills.forEach(s => {
    if (selectedIds.includes(s.id)) selectedMap.set(s.id, s);
  });

  const groupedAvailable = groupByCategory(availableSkills);
  const finalSkills = [];

  for (const [catName, catSkills] of Object.entries(groupedAvailable)) {
    const alreadyInCat = Array.from(selectedMap.values()).filter(s => s.categoryName === catName);
    let needed = Math.max(MIN_SKILLS_PER_CATEGORY - alreadyInCat.length, 0);

    finalSkills.push(...alreadyInCat.slice(0, MAX_SKILLS_PER_CATEGORY));

    if (needed > 0) {
      const unusedInCat = catSkills.filter(s => !selectedMap.has(s.id));
      finalSkills.push(...unusedInCat.slice(0, needed));
    }
  }

  return finalSkills.map(s => s.id);
}

/**
 * Un examen evalúa como máximo MAX_SKILLS_PER_EXAM competencias: si la selección
 * (de Gemini, del caché o del emparejamiento local) se pasa, se reduce repartiendo
 * por categorías para no perder variedad.
 */
async function limitSkillIds(ids) {
  if (ids.length <= MAX_SKILLS_PER_EXAM) return ids;
  const available = await fetchAvailableSkillsWithCategory();
  const byId = new Map(available.map(skill => [skill.id, skill]));
  return capSkillSelection(ids.map(id => byId.get(id) ?? { id, categoryName: 'General' }));
}

// `%` y `_` son comodines de ilike: se escapan para comparar el cargo tal cual lo escribió la persona.
const escapeLike = value => value.replace(/[\\%_]/g, '\\$&');

/**
 * 1. Resolver habilidades por cargo (Cache -> Gemini -> Local Matcher)
 */
export const getSkillsForJobTitle = async (jobTitle) => {
  if (!jobTitle || !jobTitle.trim()) {
    throw new Error("El cargo laboral es requerido.");
  }

  const normalizedTitle = jobTitle.trim().toLowerCase();

  try {
    const { data: cached } = await supabase
      .from('job_title_skills')
      .select('job_title, skill_ids, source, approved_by')
      .ilike('job_title', escapeLike(normalizedTitle))
      .maybeSingle();

    if (cached && cached.skill_ids && cached.skill_ids.length > 0) {
      const { data: skillsData } = await supabase
        .from('skills')
        .select(SKILL_ROW)
        .in('id', await limitSkillIds(cached.skill_ids));

      return {
        source: cached.source || 'cache',
        isCached: true,
        approved_by: cached.approved_by,
        jobTitle: cached.job_title,
        skills: (skillsData || []).filter(Boolean)
      };
    }

    const availableSkills = await fetchAvailableSkillsWithCategory();
    let finalSkillIds = [];

    try {
      const geminiResult = await resolveJobSkillsWithGemini(normalizedTitle, availableSkills);
      if (geminiResult && geminiResult.selectedIds) {
        finalSkillIds = await ensureFullCategoryCoverage(normalizedTitle, availableSkills, geminiResult.selectedIds);
      } else {
        finalSkillIds = localSkillMatchByCategory(normalizedTitle, availableSkills);
      }
    } catch {
      finalSkillIds = localSkillMatchByCategory(normalizedTitle, availableSkills);
    }

    if (!finalSkillIds || finalSkillIds.length === 0) {
      finalSkillIds = localSkillMatchByCategory(normalizedTitle, availableSkills);
    }

    finalSkillIds = await limitSkillIds(finalSkillIds);

    const { data: skillsData } = await supabase
      .from('skills')
      .select(SKILL_ROW)
      .in('id', finalSkillIds);

    return {
      source: 'gemini',
      isCached: false,
      approved_by: null,
      jobTitle: normalizedTitle,
      skills: (skillsData || []).filter(Boolean)
    };
  } catch {
    const avail = await fetchAvailableSkillsWithCategory();
    const fallbackIds = localSkillMatchByCategory(normalizedTitle, avail);
    const { data: fallbackTax } = await supabase.from('skills').select(SKILL_ROW).in('id', fallbackIds);
    return {
      source: 'fallback',
      isCached: false,
      approved_by: null,
      jobTitle: normalizedTitle,
      skills: (fallbackTax || []).filter(Boolean)
    };
  }
};

/**
 * Aprobar habilidades para un cargo
 */
export const approveJobTitleSkills = async (jobTitle, skillIds, userId) => {
  const normalizedTitle = (jobTitle || '').trim().toLowerCase();

  const { data, error } = await supabase
    .from('job_title_skills')
    .upsert({
      job_title: normalizedTitle,
      skill_ids: skillIds,
      approved_by: userId || null,
      source: 'manual',
      updated_at: new Date().toISOString()
      // Sin `onConflict` volvía a insertar y fallaba al aprobar por segunda vez el mismo cargo (job_title es único).
    }, { onConflict: 'job_title' })
    .select()
    .single();

  if (error) throw error;
  return data;
};

/**
 * 2. Examen diagnóstico: generación con Gemini, versiones, resultados e informes.
 * La lógica vive en diagnostic/laboratoryExamService.js.
 */
const examService = createLaboratoryExamService(createSupabaseDiagnosticRepository(), { loadCompanyBrief, getCompanyContext });

export const {
  generateDiagnosticExam,
  regenerateCompetency,
  saveDefinitiveExam,
  getAllExams,
  getExamDetail,
  getExamReport,
  getTargetContext,
  deleteExamVersion,
} = examService;
