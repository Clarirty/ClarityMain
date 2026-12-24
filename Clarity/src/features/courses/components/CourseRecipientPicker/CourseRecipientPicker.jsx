import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, UsersRound } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import { MultiSearchSelect } from '@/components/form';
import { Tabs } from '@/components/ui';
import { reachedPeople } from '@/features/groups/groupService';
import './CourseRecipientPicker.css';

const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const GROUP = 'group:';
const PERSON = 'user:';

/**
 * Con quién se comparte un curso no listado: un solo buscador con grupos de la empresa (se arman en Equipo) y
 * personas. Solo lo recibirán ellas, asignado y con el plazo del curso.
 */
export default function CourseRecipientPicker({ userIds, groupIds, onChange, variant = 'search', title = 'Quién lo ve' }) {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('groups');
  const [query, setQuery] = useState('');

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
  const manage = <Link to="/admin/equipo?vista=grupos">{options.groups.length ? 'Editar grupos' : 'Crear un grupo'}</Link>;
  const totalText = total ? `${total} ${total === 1 ? 'persona recibirá' : 'personas recibirán'} este curso. Quien entre después a un grupo elegido también lo recibe.` : 'Elige al menos un grupo o una persona.';

  if (variant === 'list') {
    const text = query.trim().toLocaleLowerCase('es');
    const rows = (tab === 'groups'
      ? options.groups.map(group => ({ value: `${GROUP}${group.id}`, label: group.name, meta: `${group.member_ids.length} ${group.member_ids.length === 1 ? 'persona' : 'personas'}` }))
      : options.people.map(person => ({ value: `${PERSON}${person.id}`, label: person.full_name || person.email, meta: [person.role === 'Admin' ? 'Administración' : person.cargo, person.email].filter(Boolean).join(' · ') })))
      .filter(row => !text || `${row.label} ${row.meta}`.toLocaleLowerCase('es').includes(text));
    const toggle = value => change(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]);
    return (
      <section className="course-recipients course-recipients--list">
        <h4>{title}</h4>
        <Tabs variant="line" ariaLabel="Destinatarios" activeTab={tab} onChange={setTab} tabs={[{ id: 'groups', label: 'Grupos' }, { id: 'people', label: 'Personas' }]} />
        <label className="course-recipients__search"><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar destinatarios" aria-label="Buscar destinatarios" /></label>
        {rows.length ? <ul className="course-recipients__list">
          {rows.map(row => <li key={row.value}><label>
            <input type="checkbox" checked={selected.includes(row.value)} onChange={() => toggle(row.value)} />
            <span><strong>{row.label}</strong><small>{row.meta}</small></span>
          </label></li>)}
        </ul> : <p className="course-recipients__loading">{text ? 'Nada coincide con esa búsqueda.' : tab === 'groups' ? 'Aún no hay grupos.' : 'Aún no hay personas.'}</p>}
        <div className="course-recipients__foot">
          <p className="course-recipients__total" aria-live="polite">{totalText}</p>
          {manage}
        </div>
      </section>
    );
  }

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
        {manage}
      </div>
    </div>
  );
}
