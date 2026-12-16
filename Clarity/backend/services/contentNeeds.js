/**
 * Agrupa las necesidades de contenido abiertas por competencia: para quien
 * crea cursos importa más "Excel Básico lo necesitan 5 personas de 2 empresas,
 * la primera vence el 20" que cinco filas sueltas.
 *
 * Orden: primero lo que vence antes; lo que no tiene fecha va al final, y a
 * igualdad de fecha primero la competencia que afecta a más personas.
 */
export function groupContentNeeds(rows) {
  const groups = new Map();

  for (const row of rows) {
    const group = groups.get(row.skill_id) ?? {
      skill_id: row.skill_id,
      skill_name: row.skills?.name || 'Competencia',
      peopleIds: new Set(),
      companies: new Map(),
      sources: new Set(),
      next_due_at: null,
      requested_at: row.created_at,
      total: 0,
    };
    group.total += 1;
    if (row.user_id) group.peopleIds.add(row.user_id);
    group.companies.set(row.company_id, row.companies?.name || 'Organización');
    group.sources.add(row.source);
    if (row.due_at && (!group.next_due_at || Date.parse(row.due_at) < Date.parse(group.next_due_at))) group.next_due_at = row.due_at;
    if (Date.parse(row.created_at) < Date.parse(group.requested_at)) group.requested_at = row.created_at;
    groups.set(row.skill_id, group);
  }

  const dueTime = group => (group.next_due_at ? Date.parse(group.next_due_at) : Infinity);
  return [...groups.values()]
    .map(({ peopleIds, companies, sources, ...group }) => {
      const byName = [...companies].sort((a, b) => a[1].localeCompare(b[1], 'es'));
      return { ...group, people: peopleIds.size, companies: byName.map(([, name]) => name), company_ids: byName.map(([id]) => id), sources: [...sources] };
    })
    .sort((a, b) => (dueTime(a) - dueTime(b)) || (b.people - a.people) || a.skill_name.localeCompare(b.skill_name, 'es'));
}
