export const skillsText = (count) => `${count} ${count === 1 ? "habilidad" : "habilidades"}`;

/** Resumen de lo que cambió al cargar o reemplazar la taxonomía, para el aviso final. */
export function replacementSummary(result) {
  const parts = [`${result.kept} siguen`, `${result.created} nuevas`];
  if (result.reassigned) parts.push(`${result.reassigned} reasignadas`);
  if (result.dropped) parts.push(`${result.dropped} quitadas`);
  return parts.join(", ");
}

/** Filtra la taxonomía por texto (habilidad, descripción, categoría o subcategoría) y por los selectores. */
export function filterTaxonomy(items, { searchQuery, categoryFilter, subcategoryFilter }) {
  const query = searchQuery.toLowerCase();
  return items.filter((item) => {
    const matchSearch = [item.skill, item.description, item.category, item.subcategory].some((text) => text?.toLowerCase().includes(query));
    return matchSearch && (!categoryFilter || item.category === categoryFilter) && (!subcategoryFilter || item.subcategory === subcategoryFilter);
  });
}
