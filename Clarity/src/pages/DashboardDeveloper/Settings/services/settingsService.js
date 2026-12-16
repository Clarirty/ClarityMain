import { apiFetch } from "@/lib/apiClient";
/**
 * settingsService.js
 * Servicio de conexión directa con la base de datos Supabase a través de la API REST del backend.
 * Sincronización real con Supabase sin fallbacks ficticios en memoria local.
 */

const API_URL = "/taxonomy";

/** Cargar items de la taxonomía directamente desde Supabase */
export const getTaxonomyItems = async () => {
  const response = await apiFetch(API_URL);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Error ${response.status} al consultar la taxonomía en la base de datos.`);
  }
  return await response.json();
};

/** Guardar nuevo item o actualizar existente en Supabase */
export const saveTaxonomyItem = async (itemData, idToEdit = null) => {
  const url = idToEdit ? `${API_URL}/${idToEdit}` : API_URL;
  const method = idToEdit ? "PUT" : "POST";

  const response = await apiFetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(itemData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Error al ${idToEdit ? 'actualizar' : 'crear'} la habilidad en la base de datos.`);
  }

  return await getTaxonomyItems();
};

const postJson = async (url, body, fallbackMessage) => {
  const response = await apiFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || fallbackMessage);
  }
  return response.json();
};

/** Qué pasaría con cada habilidad al cargar la lista final (no cambia nada). */
export const previewTaxonomyReplacement = (items) =>
  postJson(`${API_URL}/replace/preview`, { items }, "No pudimos revisar la lista.");

/**
 * Carga la lista final en un solo paso. `decisions`: { [id de la habilidad que sale]: nombre en la lista final | null }.
 * Devuelve el resumen de lo que cambió.
 */
export const applyTaxonomyReplacement = (items, decisions) =>
  postJson(`${API_URL}/replace`, { items, decisions }, "No pudimos cargar la taxonomía. No se cambió nada.");

/** Eliminar item individual de la taxonomía en Supabase */
export const deleteTaxonomyItem = async (id) => {
  const response = await apiFetch(`${API_URL}/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Error al eliminar la habilidad de la base de datos.');
  }

  return await getTaxonomyItems();
};

/** Eliminar múltiples items de la taxonomía en lote en Supabase */
export const bulkDeleteTaxonomyItems = async (ids = []) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    return await getTaxonomyItems();
  }

  const response = await apiFetch(`${API_URL}/bulk-delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Error al eliminar las habilidades seleccionadas de la base de datos.');
  }

  return await getTaxonomyItems();
};
