import React, { useState } from 'react';
import { Button, EmptyState, SlideOver } from '@/components/ui';
import { Input } from '@/components/form';
import { LoadError, RowsSkeleton, useConfirm, useToast } from '@/components/feedback';
import { Plus, Users } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import { createGroup, deleteGroup, updateGroup } from '@/features/groups/groupService';
import PeopleChecklist from './components/PeopleChecklist';
import { initials } from './teamStatus';
import './TeamGroups.css';

const AVATARS = 4;

const averageScore = people => {
  const scores = people.filter(person => !person.diagnostic.pending && person.diagnostic.score !== null).map(person => person.diagnostic.score);
  return scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
};

/**
 * Grupos de personas de la empresa (p. ej. «Recursos Humanos»). Sirven para compartir cursos no listados:
 * quien entra a un grupo recibe enseguida los cursos que se comparten con él.
 *
 * @param {object[]} members       equipo completo
 * @param {object[]|null} groups   null mientras carga
 * @param {Function} setGroups
 * @param {Error|null} error       si la lista no cargó
 * @param {Function} onRetry
 * @param {Function} canTrain      si a una persona se le pueden asignar cursos
 * @param {Function} onAssign      recibe los ids a los que asignar un curso
 */
export default function TeamGroups({ members, groups, setGroups, error, onRetry, canTrain, onAssign }) {
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const { run, busy } = useInFlight();
  const [editing, setEditing] = useState(null); // { id?, name, userIds }
  const [query, setQuery] = useState('');
  const [formError, setFormError] = useState('');

  const people = members.filter(member => member.status === 'active');
  const byId = new Map(people.map(person => [person.id, person]));

  const open = group => { setFormError(''); setQuery(''); setEditing(group ? { id: group.id, name: group.name, userIds: group.member_ids } : { name: '', userIds: [] }); };
  const name = editing?.name.trim() || '';
  const text = query.trim().toLocaleLowerCase('es');
  const matches = people
    .filter(person => !text || `${person.name} ${person.email} ${person.cargo}`.toLocaleLowerCase('es').includes(text))
    .map(person => ({ id: person.id, name: person.name, detail: person.role === 'Admin' ? 'Administración' : person.cargo }));
  const toggle = id => setEditing(current => ({ ...current, userIds: current.userIds.includes(id) ? current.userIds.filter(item => item !== id) : [...current.userIds, id] }));

  const save = event => {
    event.preventDefault();
    if (!name) return undefined;
    return run(async () => {
      setFormError('');
      try {
        const body = { name, userIds: editing.userIds };
        const saved = editing.id ? await updateGroup(editing.id, body) : await createGroup(body);
        setGroups(current => [...(current || []).filter(group => group.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'es')));
        toast.success(editing.id ? 'Grupo actualizado.' : 'Grupo creado.');
        setEditing(null);
      } catch (cause) { setFormError(cause.message || 'No pudimos guardar el grupo.'); }
    }, 'save');
  };

  const remove = async () => {
    const group = editing;
    const accepted = await confirm({
      title: `Eliminar «${group.name}»`,
      description: 'Las personas conservan los cursos que ya recibieron por este grupo, con su avance.',
      confirmLabel: 'Eliminar grupo', tone: 'danger',
    });
    if (!accepted) return;
    await run(async () => {
      try {
        await deleteGroup(group.id);
        setGroups(current => current.filter(item => item.id !== group.id));
        setEditing(null);
        toast.success('Grupo eliminado.');
      } catch (cause) { toast.error(cause.message || 'No pudimos eliminar el grupo.'); }
    }, 'delete');
  };

  if (error) return <LoadError title="No pudimos cargar los grupos" description={error.message} onRetry={onRetry} />;
  if (!groups) return <RowsSkeleton label="Cargando los grupos…" rows={4} />;

  const count = editing?.userIds.length ?? 0;

  return (
    <div className="team-groups">
      <div className="team-groups__toolbar">
        <p>Usa los grupos para compartir cursos y comparar resultados.</p>
        <Button iconLeft={<Plus size={16} />} onClick={() => open(null)}>Crear grupo</Button>
      </div>

      {!groups.length ? (
        <div className="team-groups__empty">
          <EmptyState icon={<Users size={24} />} title="Aún no tienes grupos" description="Crea uno y elígelo al compartir un curso."
            action={<Button size="sm" onClick={() => open(null)}>Crear grupo</Button>} />
        </div>
      ) : (
        <div className="team-groups__grid">
          {groups.map(group => {
            const groupPeople = group.member_ids.map(id => byId.get(id)).filter(Boolean);
            const average = averageScore(groupPeople);
            const assignableIds = groupPeople.filter(canTrain).map(person => person.id);
            return (
              <article key={group.id} className="team-group">
                <h3>{group.name}</h3>
                <div className="team-group__people" aria-label={`Integrantes de ${group.name}`}>
                  {groupPeople.slice(0, AVATARS).map(person => <span key={person.id} title={person.name}>{initials(person.name)}</span>)}
                  {groupPeople.length > AVATARS && <span className="team-group__more">+{groupPeople.length - AVATARS}</span>}
                  {!groupPeople.length && <small>Sin personas todavía</small>}
                </div>
                <p>{group.member_ids.length} {group.member_ids.length === 1 ? 'integrante' : 'integrantes'}{average !== null && ` · promedio ${average}%`}</p>
                <div className="team-group__actions">
                  <Button variant="outline" size="sm" onClick={() => open(group)}>Editar</Button>
                  <Button variant="ghost" size="sm" disabled={!assignableIds.length} onClick={() => onAssign(assignableIds)}>Asignar curso</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SlideOver isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Editar grupo' : 'Crear grupo'}
        footer={editing && <>
          {editing.id && <Button variant="ghost" className="team-groups__delete" type="button" onClick={remove} disabled={busy}>Eliminar grupo</Button>}
          <Button variant="ghost" type="button" onClick={() => setEditing(null)}>Cancelar</Button>
          <Button type="submit" form="team-group-form" loading={busy} disabled={!name}>Guardar grupo</Button>
        </>}>
        {editing && (
          <form id="team-group-form" className="team-groups__form" onSubmit={save}>
            <Input id="group-name" label="Nombre del grupo" fullWidth maxLength={60} value={editing.name} placeholder="Ej.: Recursos Humanos" onChange={event => setEditing(current => ({ ...current, name: event.target.value }))} />
            <Input id="group-search" type="search" label="Buscar integrantes" fullWidth value={query} placeholder="Nombre o cargo" onChange={event => setQuery(event.target.value)} />
            {matches.length
              ? <PeopleChecklist people={matches} isChecked={id => editing.userIds.includes(id)} onToggle={toggle} />
              : <p className="people-list-empty">No hay personas activas con esa búsqueda.</p>}
            <p className="team-groups__count">{count} {count === 1 ? 'integrante elegido' : 'integrantes elegidos'}</p>
            {formError && <p className="team-groups__error" role="alert">{formError}</p>}
          </form>
        )}
      </SlideOver>
      {confirmDialog}
    </div>
  );
}
