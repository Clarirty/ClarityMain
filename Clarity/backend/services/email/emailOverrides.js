import { supabase } from '../../config/supabase.js';
import { resolveTexts } from './emailTexts.js';

/**
 * Textos de los correos que se editaron en Settings (tabla email_templates: una fila por
 * correo, con solo los campos que difieren del texto original). Quien no se edita sigue usando el
 * texto escrito en la app.
 */
const TABLE = 'email_templates';
const FIELDS = ['subject', 'heading', 'intro', 'outro'];
const CACHE_MS = 30_000;

let cache = null;
let cachedAt = 0;

export function invalidateEmailOverrides() {
  cache = null;
}

const toTexts = (row) => Object.fromEntries(FIELDS.filter((field) => row[field] != null).map((field) => [field, row[field]]));

/** Todos los textos editados, por id de correo. Lanza el error de la base si no se puede leer. */
export async function loadEmailOverrides({ db = supabase, now = Date.now } = {}) {
  if (cache && now() - cachedAt < CACHE_MS) return cache;
  const { data, error } = await db.from(TABLE).select('email_id, subject, heading, intro, outro');
  if (error) throw error;
  cache = Object.fromEntries((data ?? []).map((row) => [row.email_id, toTexts(row)]));
  cachedAt = now();
  return cache;
}

/**
 * Los textos con los que se envía un correo: los editados y, donde no hay, los originales.
 * Nunca falla: si la tabla no existe o no responde, el correo sale con sus textos originales.
 */
export async function loadEmailTexts(id, defaults, options = {}) {
  try {
    return resolveTexts(defaults, (await loadEmailOverrides(options))[id]);
  } catch (error) {
    console.warn(`[email] No se pudieron leer los textos editados de "${id}": se usan los originales (${error.message ?? error}).`);
    return defaults;
  }
}

/** Guarda lo editado de un correo (los campos en null vuelven al texto original). Sin cambios, borra la fila. */
export async function saveEmailOverride(id, texts, actorId, { db = supabase } = {}) {
  invalidateEmailOverrides();
  if (FIELDS.every((field) => texts[field] == null)) return deleteEmailOverride(id, { db });
  const row = { email_id: id, updated_by: actorId ?? null, updated_at: new Date().toISOString(), ...Object.fromEntries(FIELDS.map((field) => [field, texts[field] ?? null])) };
  const { error } = await db.from(TABLE).upsert(row, { onConflict: 'email_id' });
  if (error) throw error;
}

/** Restaura el texto original de un correo. */
export async function deleteEmailOverride(id, { db = supabase } = {}) {
  invalidateEmailOverrides();
  const { error } = await db.from(TABLE).delete().eq('email_id', id);
  if (error) throw error;
}
