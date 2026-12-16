import React, { useEffect, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import { MultiSearchSelect } from '@/components/form';

const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

/**
 * Filtro del resumen: un solo buscador con los grupos de la empresa y sus personas. Se elige uno a la vez; quitar
 * la ficha vuelve a todo el equipo. Avisa el alcance elegido con `onChange({ type, id, label })` o `null`.
 */
export default function ScopeFilter({ scope, onChange }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/assignments/options', { signal: controller.signal })
      .then(data => setItems([
        ...(data.groups || []).map(group => ({
          value: `group:${group.id}`, type: 'group', id: group.id, label: group.name, keywords: 'grupo',
          meta: `Grupo · ${group.member_ids.length} ${group.member_ids.length === 1 ? 'persona' : 'personas'}`,
          icon: <UsersRound size={15} />,
        })),
        ...(data.people || []).map(person => {
          const name = person.full_name || person.email;
          return {
            value: `user:${person.id}`, type: 'person', id: person.id, label: name, icon: initials(name),
            meta: [person.role === 'Admin' ? 'Administración' : person.cargo, person.email].filter(Boolean).join(' · '),
          };
        }),
      ]))
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause.message || 'No pudimos cargar los grupos y las personas.'); });
    return () => controller.abort();
  }, []);

  const value = scope ? `${scope.type === 'group' ? 'group' : 'user'}:${scope.id}` : null;
  const choose = values => {
    const picked = items.find(item => item.value === values.at(-1));
    onChange(picked ? { type: picked.type, id: picked.id, label: picked.label } : null);
  };

  return (
    <MultiSearchSelect
      label="Grupo o persona"
      placeholder="Todo el equipo"
      options={items}
      selected={value ? [value] : []}
      selectedItems={scope ? [{ value, label: scope.label, icon: scope.type === 'group' ? <UsersRound size={15} /> : initials(scope.label) }] : []}
      onChange={choose}
      chipsLabel="Resultados de"
      closeOnSelect
      emptyText="Ningún grupo ni persona coincide con esa búsqueda."
      error={error || undefined}
    />
  );
}
