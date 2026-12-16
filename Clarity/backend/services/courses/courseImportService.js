import { createHash } from 'node:crypto';
import { supabase } from '../../config/supabase.js';
import { statusError } from '../../utils/httpErrors.js';
import { fetchAllPages } from '../../utils/fetchAllPages.js';
import { translateCourseError } from '../coursePolicy.js';
import { parseCourseMarkdown } from './markdownCourseImport.js';

/** Un archivo = un curso. */
export const IMPORT_MAX_FILES = 50;

const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLocaleLowerCase('es').replace(/\s+/g, ' ');

/**
 * Clave de creación estable: la misma persona y el mismo título dan la misma
 * clave. `save_managed_course` devuelve el curso existente si la clave ya se
 * usó, así que volver a subir un archivo no duplica cursos.
 */
export function importCreationKey(actorId, title) {
  const hex = createHash('sha256').update(`markdown-import|${actorId}|${normalize(title)}`).digest('hex');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const moduleSummary = block => ({
  type: block.type,
  title: block.title,
  ...(block.type === 'quiz' ? { questions: block.data.questions.length } : {}),
});

/**
 * Carga masiva de cursos desde Markdown, solo para el equipo de Clarity. Cada
 * archivo es un curso con todos sus módulos. `preview` lee los archivos y dice qué se creará y qué está mal, sin guardar
 * nada. `run` vuelve a leerlos (nunca confía en una vista previa del cliente)
 * y crea como borradores los cursos sin errores, con la misma función que usa
 * el editor, para que pasen exactamente las mismas reglas.
 */
export function createCourseImportService(db = supabase, { save } = {}) {
  async function analyze(actor, files) {
    if (actor.role !== 'Developer') throw statusError(403, 'IMPORT_REQUIRES_DEVELOPER', 'Solo el equipo de Clarity puede cargar cursos de forma masiva.');
    if (files.length > IMPORT_MAX_FILES) throw statusError(400, 'IMPORT_TOO_MANY_FILES', `Puedes cargar hasta ${IMPORT_MAX_FILES} cursos (archivos) por vez. Divídelos en varias cargas.`);

    const taxonomy = await fetchAllPages(() => db.from('skills').select('id, skill:name').order('id'));
    const byName = new Map();
    for (const skill of taxonomy) byName.set(normalize(skill.skill), [...(byName.get(normalize(skill.skill)) || []), skill]);

    // Cada archivo es un curso.
    const seenTitles = new Map();
    const courses = files.map(file => {
      const course = parseCourseMarkdown(file.content);
      const errors = [...course.errors];
      const competencies = course.competencies.map(name => {
        const matches = byName.get(normalize(name)) || [];
        if (!matches.length) errors.push({ line: course.line, message: `La competencia "${name}" no existe en la taxonomía de Clarity.` });
        if (matches.length > 1) errors.push({ line: course.line, message: `La competencia "${name}" está duplicada en la taxonomía; Clarity debe revisarla antes de usarla.` });
        return matches.length === 1 ? matches[0].skill : name;
      });
      if (new Set(competencies.map(normalize)).size !== competencies.length) errors.push({ line: course.line, message: 'Hay una competencia repetida.' });
      const titleKey = normalize(course.title || '');
      if (titleKey && seenTitles.has(titleKey)) errors.push({ line: course.line, message: `Otro archivo de esta carga tiene el mismo título (${seenTitles.get(titleKey)}).` });
      else if (titleKey) seenTitles.set(titleKey, file.name);
      return { file: file.name, ...course, competencies, errors, creation_key: course.title ? importCreationKey(actor.id, course.title) : null };
    });

    const keys = courses.map(course => course.creation_key).filter(Boolean);
    const existing = new Map();
    for (let index = 0; index < keys.length; index += 100) {
      const { data, error } = await db.from('courses').select('id, creation_key').in('creation_key', keys.slice(index, index + 100));
      if (error) throw error;
      for (const row of data || []) existing.set(row.creation_key, row.id);
    }
    for (const course of courses) {
      course.status = course.errors.length ? 'error' : existing.has(course.creation_key) ? 'exists' : 'ready';
      course.existing_id = existing.get(course.creation_key) || null;
    }
    return courses;
  }

  const present = courses => ({
    courses: courses.map(course => ({
      file: course.file, line: course.line, title: course.title, description: course.description, competencies: course.competencies,
      duration_hours: course.duration_hours, status: course.status, existing_id: course.existing_id,
      modules: course.content_blocks.map(moduleSummary), errors: course.errors,
    })),
    totals: {
      ready: courses.filter(course => course.status === 'ready').length,
      exists: courses.filter(course => course.status === 'exists').length,
      error: courses.filter(course => course.status === 'error').length,
    },
  });

  async function preview(actor, files) {
    return present(await analyze(actor, files));
  }

  async function run(actor, files) {
    const results = [];
    for (const course of await analyze(actor, files)) {
      if (course.status !== 'ready') {
        results.push({ file: course.file, line: course.line, title: course.title, status: course.status === 'exists' ? 'skipped' : 'error', id: course.existing_id, errors: course.errors });
        continue;
      }
      try {
        const saved = await save(actor, {
          creation_key: course.creation_key,
          title: course.title,
          description: course.description,
          competencies: course.competencies,
          duration_hours: course.duration_hours,
          content_blocks: course.content_blocks,
          status: 'draft',
        });
        results.push({ file: course.file, line: course.line, title: course.title, status: 'created', id: saved.id, errors: [] });
      } catch (cause) {
        const error = translateCourseError(cause);
        const message = error.status && error.status < 500 ? error.message : 'No pudimos guardar este curso. Intenta de nuevo.';
        if (!error.status || error.status >= 500) console.error('[courses] carga masiva', cause);
        results.push({ file: course.file, line: course.line, title: course.title, status: 'error', id: null, errors: [{ line: course.line, message }] });
      }
    }
    return {
      results,
      totals: {
        created: results.filter(item => item.status === 'created').length,
        skipped: results.filter(item => item.status === 'skipped').length,
        error: results.filter(item => item.status === 'error').length,
      },
    };
  }

  return { preview, run };
}
