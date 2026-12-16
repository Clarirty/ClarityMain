/**
 * Lee todas las filas de una consulta de Supabase por páginas. La API corta cada respuesta en 1000 filas
 * y lo hace sin avisar: sin esto, una lista larga quedaría incompleta. La consulta debe traer un orden
 * estable para que las páginas no se repitan ni se salten filas.
 */
export async function fetchAllPages(makeQuery, pageSize = 500) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await makeQuery().range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
