import { z } from 'zod';

/**
 * Perfil estructurado de la empresa que extrae el modelo de las respuestas del
 * cuestionario. Todo es opcional: lo que las respuestas no dicen queda en
 * null / lista vacía, nunca inventado. Se valida y recorta aquí porque la
 * salida del modelo no es de fiar (tipos erróneos, textos largos, listas sin fin).
 */
const text = (max) => z.string().trim().min(1).max(max).nullable().catch(null);
const list = (max, item) =>
  z
    .array(item)
    .catch([])
    .transform((items) => items.filter(Boolean).slice(0, max));
const listOfText = (max, itemMax = 200) =>
  list(
    max,
    z.string().trim().min(1).max(itemMax).nullable().catch(null)
  );

const objective = z
  .object({ text: z.string().trim().min(1).max(300), target: text(120), deadline: text(80) })
  .nullable()
  .catch(null);

export const companyProfileSchema = z.object({
  objectives: list(8, objective),
  gaps: listOfText(8, 250),
  team: z
    .object({
      size: text(80),
      areas: listOfText(10, 80),
      experience: text(160),
      digitalLevel: text(160),
    })
    .catch({ size: null, areas: [], experience: null, digitalLevel: null }),
  values: listOfText(8, 120),
  tools: listOfText(12, 80),
});
