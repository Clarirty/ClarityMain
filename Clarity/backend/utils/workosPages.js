/**
 * Lee TODAS las páginas de un listado de WorkOS. Cada llamada devuelve como mucho `limit` elementos y un cursor
 * (`listMetadata.after`) para la siguiente página; con `limit` el SDK solo trae la primera. Sin esto, una lista
 * con más de 100 usuarios, organizaciones o miembros salía incompleta y sin avisar.
 *
 * Devuelve `{ data }`, con la misma forma que una página, para que el código que ya leía `.data` no cambie:
 *
 *   listAllWorkos(options => workos.userManagement.listUsers({ ...params, ...options }))
 */
export async function listAllWorkos(fetchPage, { pageSize = 100, maxPages = 100 } = {}) {
  const data = [];
  let after;
  for (let page = 0; page < maxPages; page += 1) {
    const result = await fetchPage({ limit: pageSize, ...(after ? { after } : {}) });
    data.push(...result.data);
    after = result.listMetadata?.after;
    if (!after || result.data.length === 0) break;
  }
  return { data };
}
