import { useState } from "react";

/**
 * Pagina un arreglo ya filtrado en el cliente (10 por página por defecto).
 * Puerto de ClarityAuth/lib/use-paged-list.ts.
 *
 * Vuelve a la página 1 cada vez que el resultado filtrado cambia (nueva
 * referencia del arreglo, típicamente desde un useMemo), para no quedar
 * "atrapado" en una página vacía tras cambiar la búsqueda o un filtro. El
 * reset ocurre durante el render, no en un efecto — es el patrón que React
 * recomienda para "ajustar estado cuando cambia una prop".
 */
export function usePagedList(items, pageSize = 10) {
  const [page, setPage] = useState(1);
  const [prevItems, setPrevItems] = useState(items);

  if (items !== prevItems) {
    setPrevItems(items);
    setPage(1);
  }

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  return { page: safePage, setPage, pageCount, pageItems, totalItems: items.length, pageSize };
}
