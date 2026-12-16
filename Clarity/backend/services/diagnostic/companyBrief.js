import { createHash } from 'node:crypto';

import { asPromptData } from '../../utils/promptData.js';

/**
 * Resumen ("brief") del contexto de una empresa para personalizar sus exámenes diagnósticos.
 *
 * Es lo ÚNICO de la empresa que viaja a la IA, así que se arma con tres cuidados:
 * 1. Mínimo necesario: actividad, objetivos, brechas, herramientas, equipo y estilo. Nunca nombres, correos ni
 *    datos de las personas de la empresa (el cuestionario no los pide, y aquí además se limpian).
 * 2. Saneado: se quitan correos, enlaces y números largos (teléfonos, identificaciones), y cada texto queda en
 *    una línea, sin comillas ni etiquetas, con largo acotado (`asPromptData`).
 * 3. Reproducible: lleva una huella (`hash`) del contenido, para saber con qué contexto se generó cada examen.
 *
 * Límite conocido: no se pueden detectar nombres propios de personas dentro de un texto libre. Se mitiga avisando
 * en el cuestionario que no los escriban.
 */

/** Cuántas secciones útiles (objetivos, brechas, herramientas) hacen falta para personalizar. Ver DISENO D11. */
export const MIN_USEFUL_SECTIONS = 1;

const LIMITS = { activity: 300, item: 160, shortItem: 100, objectives: 5, gaps: 5, tools: 10, values: 5, areas: 6 };
const REDACTED = '[dato omitido]';

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const URL_LIKE = /(?:https?:\/\/|www\.)\S+/gi;
const NUMBER_RUN = /\+?\d[\d\s().-]{5,}\d/g;
const YEAR_RANGE = /^\d{4}\s*[-–]\s*\d{4}$/;
const MIN_REDACTED_DIGITS = 7;

/** Quita correos, enlaces y números largos (teléfonos, NIT, cédulas). Cifras de negocio cortas se conservan ("30 %", "25 personas"). */
export function scrubPersonalData(text) {
  return String(text ?? '')
    .replace(EMAIL, REDACTED)
    .replace(URL_LIKE, REDACTED)
    .replace(NUMBER_RUN, (match) => {
      if (YEAR_RANGE.test(match.trim())) return match;
      return match.replace(/\D/g, '').length >= MIN_REDACTED_DIGITS ? REDACTED : match;
    });
}

const clip = (text, max) => asPromptData(scrubPersonalData(text), max);
const clipList = (items, count, max) => (Array.isArray(items) ? items : []).map((item) => clip(item, max)).filter(Boolean).slice(0, count);
const answerText = (answers, key) => answers?.[key]?.final ?? answers?.[key]?.original ?? '';

const hasContent = (value) => (Array.isArray(value) ? value.length > 0 : value && typeof value === 'object' ? Object.values(value).some(hasContent) : Boolean(value));

/** Quita campos vacíos para que el resumen (y su huella) no cambie por un "" o un [] de más. */
function compact(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => hasContent(value)));
}

function objectiveLine(objective) {
  const text = clip(objective?.text, LIMITS.item);
  if (!text) return '';
  const target = clip(objective?.target, LIMITS.shortItem);
  const deadline = clip(objective?.deadline, LIMITS.shortItem);
  return [text, target && `meta: ${target}`, deadline && `plazo: ${deadline}`].filter(Boolean).join(' · ');
}

function fromProfile(profile, answers) {
  return compact({
    actividad: clip(answerText(answers, 'activity'), LIMITS.activity),
    objetivos: (profile.objectives ?? []).map(objectiveLine).filter(Boolean).slice(0, LIMITS.objectives),
    brechas: clipList(profile.gaps, LIMITS.gaps, LIMITS.item),
    herramientas: clipList(profile.tools, LIMITS.tools, LIMITS.shortItem),
    equipo: compact({
      tamano: clip(profile.team?.size, LIMITS.shortItem),
      areas: clipList(profile.team?.areas, LIMITS.areas, LIMITS.shortItem),
      experiencia: clip(profile.team?.experience, LIMITS.shortItem),
      nivel_digital: clip(profile.team?.digitalLevel, LIMITS.shortItem),
    }),
    estilo: clipList(profile.values, LIMITS.values, LIMITS.shortItem),
  });
}

// Sin perfil estructurado (la IA no estaba disponible al guardar) se usan las respuestas, recortadas.
function fromAnswers(answers) {
  const one = (key, max) => clip(answerText(answers, key), max);
  return compact({
    actividad: one('activity', LIMITS.activity),
    objetivos: [one('goals', LIMITS.activity)].filter(Boolean),
    brechas: [one('gaps', LIMITS.activity)].filter(Boolean),
    herramientas: [one('tools', LIMITS.item)].filter(Boolean),
    equipo: compact({ tamano: one('team', LIMITS.item) }),
    estilo: [one('culture', LIMITS.item)].filter(Boolean),
  });
}

/** JSON con las claves en orden fijo: la misma información siempre da la misma huella. */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export const hashBrief = (brief) => createHash('sha256').update(canonicalJson(brief)).digest('hex');

const usefulSections = (brief) => ['objetivos', 'brechas', 'herramientas'].filter((key) => hasContent(brief[key])).length;

/**
 * @param {{ completedAt?: string|null, answers?: object, profile?: object|null }|null} context lo que guarda `companyContextService`
 * @returns {{ used: boolean, reason: 'no_context'|'insufficient'|null, source: 'profile'|'answers'|'none', hash: string|null, brief: object|null }}
 *   `used` indica si hay contexto suficiente; si no, el examen se genera solo con el cargo (genérico).
 */
export function buildCompanyBrief(context) {
  if (!context?.completedAt) return { used: false, reason: 'no_context', source: 'none', hash: null, brief: null };

  const profile = context.profile;
  const profileBrief = profile && typeof profile === 'object' ? fromProfile(profile, context.answers) : null;
  // El perfil manda; si quedó sin nada útil, se intenta con las respuestas antes de rendirse.
  const useProfile = profileBrief && usefulSections(profileBrief) >= MIN_USEFUL_SECTIONS;
  const source = useProfile ? 'profile' : 'answers';
  const brief = useProfile ? profileBrief : fromAnswers(context.answers);

  if (usefulSections(brief) < MIN_USEFUL_SECTIONS) return { used: false, reason: 'insufficient', source, hash: null, brief: null };
  return { used: true, reason: null, source, hash: hashBrief(brief), brief };
}
