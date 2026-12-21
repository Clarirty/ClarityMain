import { z } from 'zod';

import { uuidSchema } from './ids.js';

// skills.name admite 160 caracteres en la base (db/schema/04_skills.sql): el tope de aquí es el mismo.
const MAX_SKILL_NAME = 160;

export const MAX_BULK_TAXONOMY_ITEMS = 1000;

// El servicio usa 'General' cuando no llega categoría o subcategoría al crear una habilidad.
const optionalName = z
  .string()
  .trim()
  .max(120)
  .nullish()
  .transform((value) => value || undefined);

const fields = {
  description: z.string().trim().max(1000).nullish().transform((value) => value ?? undefined),
  category: optionalName,
  subcategory: optionalName,
};

export const taxonomyItemSchema = z.object({
  skill: z.string().trim().min(1, 'La habilidad es obligatoria.').max(MAX_SKILL_NAME, `El nombre de la habilidad admite hasta ${MAX_SKILL_NAME} caracteres.`),
  ...fields,
});

export const bulkDeleteTaxonomySchema = z.object({
  ids: z.array(uuidSchema).min(1, 'Selecciona al menos una habilidad.').max(MAX_BULK_TAXONOMY_ITEMS),
});

// La lista final de "Cargar / Reemplazar taxonomía": cada fila completa, sin valores por defecto.
const required = (label, max) => z.string().trim().min(1, `Falta ${label} en una fila.`).max(max, `${label} es demasiado largo en una fila.`);
const finalItemSchema = z.object({
  skill: required('la habilidad', MAX_SKILL_NAME),
  category: required('la categoría', 120),
  subcategory: required('la subcategoría', 120),
  description: z.string().trim().max(1000, 'Una descripción supera los 1000 caracteres.').nullish().transform((value) => value ?? ''),
});
const finalItemsSchema = z
  .array(finalItemSchema)
  .min(1, 'La lista final necesita al menos una habilidad.')
  .max(MAX_BULK_TAXONOMY_ITEMS, `Máximo ${MAX_BULK_TAXONOMY_ITEMS} habilidades por carga.`);

export const taxonomyReplacePreviewSchema = z.object({ items: finalItemsSchema });

// decisions: { "<id de la habilidad que sale>": "<nombre en la lista final>" | null (sin reemplazo) }
export const taxonomyReplaceApplySchema = z.object({
  items: finalItemsSchema,
  decisions: z.record(z.string().uuid(), z.string().trim().min(1).max(MAX_SKILL_NAME).nullable()).default({}),
});
