import { apiRequest } from '@/lib/apiRequest';

// Grupos de personas de la empresa (los arma su admin en Equipo).
export const listGroups = signal => apiRequest('/company-profile/groups', { signal }).then(data => data.groups || []);
export const createGroup = body => apiRequest('/company-profile/groups', { method: 'POST', body });
export const updateGroup = (id, body) => apiRequest(`/company-profile/groups/${id}`, { method: 'PUT', body });
export const deleteGroup = id => apiRequest(`/company-profile/groups/${id}`, { method: 'DELETE' });

/** Personas (ids) a las que llega una selección de personas y grupos, sin repetir. */
export function reachedPeople(userIds, groupIds, groups) {
  const reached = new Set(userIds);
  for (const group of groups) if (groupIds.includes(group.id)) group.member_ids.forEach(id => reached.add(id));
  return reached;
}
