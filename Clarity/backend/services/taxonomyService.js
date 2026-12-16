import { supabase } from '../config/supabase.js';
import { HttpError } from '../utils/httpErrors.js';
import { escapeLike } from '../utils/escapeLike.js';
import { assertNotChallengeCompetency, taxonomyDbError } from './taxonomy/taxonomyGuards.js';

/**
 * Taxonomía de habilidades: leer, crear, editar y borrar de a una o varias.
 * Cargar o reemplazar la taxonomía completa está en taxonomy/taxonomyReplacement.js.
 * Editar y borrar los hace la base en un solo paso para no dejar referencias sueltas.
 */

/** Todas las habilidades con su categoría y subcategoría. Si la consulta falla, falla: no hay lista a medias. */
export const getTaxonomy = async (db = supabase) => {
  const { data, error } = await db
    .from('skills')
    .select(`
      id,
      skill:name,
      description,
      created_at,
      updated_at,
      subcategory_id,
      subcategories:skill_subcategories (
        id,
        name,
        category_id,
        categories:skill_categories (
          id,
          name
        )
      )
    `)
    .order('created_at', { ascending: false });
  if (error) throw error;

  // Toda habilidad tiene subcategoría y toda subcategoría tiene categoría (llaves NOT NULL en la base).
  return (data || []).map((item) => ({
    id: item.id,
    skill: item.skill,
    description: item.description,
    subcategory_id: item.subcategory_id,
    subcategory: item.subcategories?.name ?? null,
    category: item.subcategories?.categories?.name ?? null,
    created_at: item.created_at,
    updated_at: item.updated_at,
  }));
};

/** Busca una fila y, si no existe, la crea; si otra petición la creó a la vez (23505), devuelve esa. */
async function findOrCreate(find, create) {
  const { data: found } = await find();
  if (found) return found;
  const { data: created, error } = await create();
  if (created) return created;
  return error?.code === '23505' ? (await find()).data : null;
}

async function getOrCreateSubcategoryId(categoryName = 'General', subcategoryName = 'General') {
  const cleanCat = categoryName.trim() || 'General';
  const cleanSub = subcategoryName.trim() || 'General';

  const cat = await findOrCreate(
    () => supabase.from('skill_categories').select('id').ilike('name', escapeLike(cleanCat)).maybeSingle(),
    () => supabase.from('skill_categories').insert([{ name: cleanCat }]).select('id').single()
  );
  if (!cat) throw new Error(`No se pudo procesar la categoría ${cleanCat}`);

  const sub = await findOrCreate(
    () => supabase.from('skill_subcategories').select('id').eq('category_id', cat.id).ilike('name', escapeLike(cleanSub)).maybeSingle(),
    () => supabase.from('skill_subcategories').insert([{ category_id: cat.id, name: cleanSub }]).select('id').single()
  );
  if (!sub) throw new Error(`No se pudo procesar la subcategoría ${cleanSub}`);

  return sub.id;
}

/** Crea una habilidad nueva en su categoría y subcategoría (las crea si no existen). */
export const createTaxonomyItem = async (itemData) => {
  const cleanSkill = (itemData.skill || '').trim();

  const { data: existing } = await supabase
    .from('skills')
    .select('id')
    .ilike('name', escapeLike(cleanSkill))
    .limit(1);

  if (existing && existing.length > 0) {
    throw new HttpError(409, `La habilidad "${cleanSkill}" ya existe en la base de datos.`);
  }

  const subcategoryId = await getOrCreateSubcategoryId(itemData.category, itemData.subcategory);

  const { data, error } = await supabase
    .from('skills')
    .insert([{ name: cleanSkill, description: itemData.description || '', subcategory_id: subcategoryId }])
    .select('id, skill:name, description, subcategory_id, created_at, updated_at')
    .single();

  if (error) {
    if (error.code === '23505') throw new HttpError(409, `La habilidad "${cleanSkill}" ya existe en la base de datos.`);
    console.error('Error al insertar la habilidad:', error);
    throw error;
  }

  return { ...data, category: itemData.category || 'General', subcategory: itemData.subcategory || 'General' };
};

async function readSkill(id) {
  const items = await getTaxonomy();
  const item = items.find((row) => row.id === id);
  if (!item) throw new HttpError(404, 'Esa habilidad ya no existe. Recarga la lista.');
  return item;
}

/**
 * Edita una habilidad: conserva su id (y con él todo lo que la usa). Lo que no llega (categoría o subcategoría) se queda como estaba.
 */
export const updateTaxonomyItem = async (id, itemData) => {
  const current = await readSkill(id);
  const next = {
    skill: itemData.skill.trim(),
    description: itemData.description ?? '',
    category: itemData.category ?? current.category,
    subcategory: itemData.subcategory ?? current.subcategory,
  };
  assertNotChallengeCompetency(current.skill, next.skill);

  const { error } = await supabase.rpc('update_skill', {
    p_id: id, p_name: next.skill, p_description: next.description, p_category: next.category, p_subcategory: next.subcategory,
  });
  if (error) throw taxonomyDbError(error);
  return { id, ...next };
};

/**
 * Borra habilidades que nadie usa. Si alguna se usa (cursos, exámenes, necesidades, cargos, intereses),
 * no se borra ninguna: para quitarla está "Reemplazar taxonomía", que pregunta a cuál pasa lo suyo.
 */
export const deleteTaxonomyItems = async (ids) => {
  const unique = [...new Set(ids)];
  const items = await getTaxonomy();
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const id of unique) {
    const item = byId.get(id);
    if (!item) throw new HttpError(404, 'Una de las habilidades ya no existe. Recarga la lista.');
    assertNotChallengeCompetency(item.skill);
  }

  const { data, error } = await supabase.rpc('delete_skills', { p_ids: unique });
  if (error) throw taxonomyDbError(error);
  return { success: true, count: Number(data) || 0 };
};
