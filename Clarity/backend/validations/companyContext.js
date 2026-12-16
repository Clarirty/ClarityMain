import { z } from 'zod';

import { isColombianCity } from '../data/colombiaCities.js';

/**
 * Preguntas del cuestionario de contexto de empresa. El texto de cada
 * pregunta, la ayuda y los ejemplos viven en el frontend
 * (src/pages/CompanyOnboarding/constants/questions.js); acá solo lo que el
 * backend tiene que hacer cumplir. Mantener las claves sincronizadas.
 */
export const CONTEXT_QUESTIONS = [
  {
    key: 'activity',
    label: 'A qué se dedica la empresa',
    min: 40,
    max: 1500,
    guidance: 'Debe quedar claro qué hace la empresa, qué ofrece, a quién (tipo de clientes) y dónde opera, solo si se mencionó.',
  },
  {
    key: 'goals',
    label: 'Objetivos de capacitación a 12 meses',
    min: 60,
    max: 1500,
    guidance: 'Objetivos de capacitación concretos, uno por viñeta si son varios, conservando cifras, plazos y metas exactas.',
  },
  {
    key: 'gaps',
    label: 'Brechas actuales del equipo',
    min: 50,
    max: 1500,
    guidance: 'Brechas o dificultades observadas, en viñetas si son varias, describiendo el hecho sin culpar a personas ni áreas.',
  },
  {
    key: 'team',
    label: 'Cómo es el equipo',
    min: 40,
    max: 1500,
    guidance: 'Composición del equipo (cantidad, áreas, antigüedad, nivel de manejo digital) tal como se indicó.',
  },
  {
    key: 'culture',
    label: 'Valores y cultura',
    min: 40,
    max: 1500,
    guidance: 'Valores y forma de trabajar como enunciados claros y sobrios, sin eslóganes.',
  },
  {
    key: 'tools',
    label: 'Herramientas y sistemas que usa el equipo',
    min: 20,
    max: 1500,
    guidance: 'Lista de herramientas y sistemas mencionados, conservando los nombres exactos sin traducirlos.',
  },
];

export const FILLER_MESSAGE = 'Tu respuesta necesita más detalle concreto sobre tu empresa. Cuéntanos un poco más con tus propias palabras.';

/**
 * Detecta relleno obvio ("aaaa…", "asdf asdf") sin depender de la IA: menos de
 * 3 palabras, o muy pocos caracteres distintos. Con la IA disponible, el
 * prompt cubre los casos más sutiles.
 */
export function looksLikeFiller(text) {
  const normalized = text.trim().toLowerCase();
  const words = normalized.split(/\s+/).filter(Boolean);
  const distinctChars = new Set(normalized.replace(/\s/g, '')).size;
  const distinctWords = new Set(words).size;
  return words.length < 3 || distinctChars < 6 || distinctWords < 3;
}

export const rewriteSchema = z.object({
  questionKey: z.enum(CONTEXT_QUESTIONS.map((q) => q.key)),
  text: z.string().trim().min(1, 'Escribe tu respuesta antes de continuar.').max(1500, 'La respuesta es demasiado larga.'),
});

const answerSchema = (question) =>
  z.object({
    original: z
      .string()
      .trim()
      .min(question.min, `Escribe al menos ${question.min} caracteres.`)
      .max(question.max)
      .refine((text) => !looksLikeFiller(text), FILLER_MESSAGE),
    // La versión reescrita por IA puede quedar más corta que el mínimo que se
    // le exige a la persona; lo que importa es que tenga contenido.
    final: z.string().trim().min(1).max(question.max * 2),
    aiRewritten: z.boolean(),
  });

export const saveContextSchema = z.object({
  answers: z.object(Object.fromEntries(CONTEXT_QUESTIONS.map((q) => [q.key, answerSchema(q)]))),
});

const detail = z.string().trim().max(150, 'Es demasiado largo.').transform((value) => value || null);

/** La ubicación solo puede ser una ciudad de Colombia de la lista (o vacía, para borrarla). */
const location = detail.refine((value) => value === null || isColombianCity(value), 'Elige una ciudad de la lista.');

/** Datos que la empresa confirma a mano: sector (texto libre) y ubicación (ciudad de la lista). */
export const companyDetailsSchema = z
  .object({ industry: detail.optional(), location: location.optional() })
  .strict()
  .refine((details) => Object.keys(details).length > 0, 'No hay nada que guardar.');
