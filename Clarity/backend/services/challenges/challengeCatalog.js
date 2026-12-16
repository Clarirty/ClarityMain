import { CHALLENGE_DEFINITIONS } from './catalog/index.js';
import { decisionsEngine } from './engines/decisions.js';
import { sceneEngine } from './engines/scene.js';

/** Motores disponibles. Cada uno sabe validar su contenido, mostrarlo sin la clave y corregir una respuesta. */
export const ENGINES = { [sceneEngine.id]: sceneEngine, [decisionsEngine.id]: decisionsEngine };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const textList = (value, min, max, itemMax) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(item => text(item, itemMax));

/** Errores de la definición de un desafío (lo común y lo de su motor); vacío si está bien. */
export function validateChallenge(definition) {
  const errors = [];
  if (!SLUG.test(definition?.id || '') || definition.id.length > 80) errors.push('El id debe ser un slug en minúsculas (por ejemplo "el-informe-que-nunca-llega").');
  if (!Number.isInteger(definition?.version) || definition.version < 1) errors.push('La versión debe ser un entero desde 1.');
  if (!text(definition?.title, 100)) errors.push('Falta el título (hasta 100 caracteres).');
  if (!text(definition?.competency, 120)) errors.push('Falta la competencia.');
  if (!text(definition?.format, 60)) errors.push('Falta el formato (por ejemplo "Escena simulada").');
  if (!['Básico', 'Medio', 'Avanzado'].includes(definition?.level)) errors.push('El nivel debe ser Básico, Medio o Avanzado.');
  if (!Number.isInteger(definition?.minutes) || definition.minutes < 1 || definition.minutes > 120) errors.push('Los minutos deben ser un entero entre 1 y 120.');
  if (!text(definition?.summary, 300)) errors.push('Falta el resumen para la tarjeta (hasta 300 caracteres).');
  if (!text(definition?.intro, 800)) errors.push('Falta el enunciado (hasta 800 caracteres).');
  if (!textList(definition?.tasks, 1, 5, 200)) errors.push('"Tu tarea" necesita entre 1 y 5 pasos.');
  if (!textList(definition?.evaluates, 1, 5, 60)) errors.push('"Qué evaluamos" necesita entre 1 y 5 criterios.');
  const engine = ENGINES[definition?.engine];
  if (!engine) errors.push(`El motor "${definition?.engine}" no existe.`);
  else errors.push(...engine.validate(definition));
  return errors;
}

/** Revisa todo el catálogo: ids únicos y definiciones completas. Lanza un error con la lista si algo falla. */
export function buildCatalog(definitions) {
  const problems = [];
  const byId = new Map();
  for (const definition of definitions) {
    const errors = validateChallenge(definition);
    if (byId.has(definition?.id)) errors.push('El id está repetido en el catálogo.');
    if (errors.length) problems.push(`${definition?.id || '(sin id)'}: ${errors.join(' ')}`);
    else byId.set(definition.id, Object.freeze(definition));
  }
  if (problems.length) throw new Error(`Hay desafíos con errores en el catálogo:\n${problems.join('\n')}`);
  return byId;
}

export const CHALLENGES = buildCatalog(CHALLENGE_DEFINITIONS);
