import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UsersRound } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import { MultiSearchSelect } from '@/components/form';
import { reachedPeople } from '@/features/groups/groupService';
import './CourseRecipientPicker.css';

const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const GROUP = 'group:';
const PERSON = 'user:';

/**
 * Con quién se comparte un curso no listado: un solo buscador con grupos de la empresa (se arman en Equipo) y
 * personas. Solo lo recibirán ellas, asignado y con el plazo del curso.
 */
export default function CourseRecipientPicker({ userIds, groupIds, onChange }) {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/assignments/options', { signal: controller.signal })
      .then(data => setOptions({ people: data.people || [], groups: data.groups || [] }))
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause.message || 'No pudimos cargar las personas de tu empresa.'); });
    return () => controller.abort();
  }, []);

  if (error) return <p className="course-recipients__error" role="alert">{error}</p>;
  if (!options) return <p className="course-recipients__loading">Cargando personas y grupos…</p>;

  const items = [
    ...options.groups.map(group => ({
      value: `${GROUP}${group.id}`, label: group.name, keywords: 'grupo',
      meta: `Grupo · ${group.member_ids.length} ${group.member_ids.length === 1 ? 'persona' : 'personas'}`,
      icon: <UsersRound size={15} />,
    })),
    ...options.people.map(person => {
      const name = person.full_name || person.email;
      return {
        value: `${PERSON}${person.id}`, label: name, icon: initials(name),
        meta: [person.role === 'Admin' ? 'Administración' : person.cargo, person.email].filter(Boolean).join(' · '),
      };
    }),
  ];
  const selected = [...groupIds.map(id => `${GROUP}${id}`), ...userIds.map(id => `${PERSON}${id}`)];
  const change = values => onChange({
    userIds: values.filter(value => value.startsWith(PERSON)).map(value => value.slice(PERSON.length)),
    groupIds: values.filter(value => value.startsWith(GROUP)).map(value => value.slice(GROUP.length)),
  });
  const total = reachedPeople(userIds, groupIds, options.groups).size;

  return (
    <div className="course-recipients">
      <MultiSearchSelect
        label="¿Quién lo recibe?"
        placeholder="Busca un grupo o una persona"
        options={items}
        selected={selected}
        onChange={change}
        chipsLabel="Grupos y personas elegidos"
        emptyText="Ningún grupo ni persona coincide con esa búsqueda."
      />
      <div className="course-recipients__foot">
        <p className="course-recipients__total" aria-live="polite">
          {total ? `Lo recibirán ${total} ${total === 1 ? 'persona' : 'personas'}. Quien entre después a un grupo elegido también lo recibe.` : 'Elige al menos un grupo o una persona.'}
        </p>
        <Link to="/admin/equipo?vista=grupos">{options.groups.length ? 'Editar grupos' : 'Crear un grupo'}</Link>
      </div>
    </div>
  );
}
