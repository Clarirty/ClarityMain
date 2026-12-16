import React, { useEffect, useState } from 'react';
import { Button, Card, EmptyState, SlideOver } from '@/components/ui';
import { Input, MultiSearchSelect } from '@/components/form';
import { LoadingState, useConfirm, useToast } from '@/components/feedback';
import { AlertCircle, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import { createGroup, deleteGroup, listGroups, updateGroup } from '@/features/groups/groupService';
import './TeamGroups.css';

const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

/**
 * Grupos de personas de la empresa (p. ej. «Recursos Humanos»). Sirven para compartir cursos no listados:
 * quien entra a un grupo recibe enseguida los cursos que se comparten con él.
 */
export default function TeamGroups({ members }) {
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const { run, busy } = useInFlight();
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { id?, name, userIds }
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listGroups(controller.signal).then(setGroups).catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, []);

  const people = members.filter(member => member.status === 'active')
    .map(member => ({ id: member.id, name: member.name, email: member.email, detail: member.role === 'Admin' ? 'Administración' : member.cargo }));
  const byId = new Map(people.map(person => [person.id, person]));

  const open = group => { setFormError(''); setEditing(group ? { id: group.id, name: group.name, userIds: group.member_ids } : { name: '', userIds: [] }); };
  const name = editing?.name.trim() || '';

  const save = event => {
    event.preventDefault();
    if (!name) return undefined;
    return run(async () => {
      setFormError('');
      try {
        const body = { name, userIds: editing.userIds };
        const saved = editing.id ? await updateGroup(editing.id, body) : await createGroup(body);
        setGroups(current => [...current.filter(group => group.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'es')));
        toast.success(editing.id ? 'Grupo actualizado.' : 'Grupo creado.');
        setEditing(null);
      } catch (cause) { setFormError(cause.message || 'No pudimos guardar el grupo.'); }
    }, 'save');
  };

  const remove = async group => {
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
        toast.success('Grupo eliminado.');
      } catch (cause) { toast.error(cause.message || 'No pudimos eliminar el grupo.'); }
    }, 'delete');
  };

  if (error) return <EmptyState icon={<AlertCircle size={28} />} title="No pudimos cargar los grupos" description={error.message} />;
  if (!groups) return <LoadingState label="Cargando los grupos…" />;

  return (
    <Card className="team-groups">
      <div className="team-groups__toolbar">
        <div>
          <h2>Grupos</h2>
          <p>Arma listas de personas, como «Recursos Humanos», para compartir con ellas cursos no listados.</p>
        </div>
        <Button size="sm" iconLeft={<Plus size={16} />} onClick={() => open(null)}>Nuevo grupo</Button>
      </div>

      {!groups.length ? (
        <EmptyState variant="soft" icon={<UsersRound size={28} />} title="Aún no tienes grupos" description="Crea uno y elígelo al compartir un curso como no listado." />
      ) : (
        <div className="team-groups__grid">
          {groups.map(group => {
            const groupPeople = group.member_ids.map(id => byId.get(id)).filter(Boolean);
            return (
              <article key={group.id} className="team-group">
                <div className="team-group__head">
                  <span className="team-group__icon"><UsersRound size={18} aria-hidden="true" /></span>
                  <div>
                    <h3>{group.name}</h3>
                    <span>{group.member_ids.length} {group.member_ids.length === 1 ? 'persona' : 'personas'}</span>
                  </div>
                </div>
                <div className="team-group__people" aria-label={`Integrantes de ${group.name}`}>
                  {groupPeople.slice(0, 6).map(person => <span key={person.id} title={person.name}>{initials(person.name)}</span>)}
                  {groupPeople.length > 6 && <span className="team-group__more">+{groupPeople.length - 6}</span>}
                  {!groupPeople.length && <small>Sin personas todavía</small>}
                </div>
                <div className="team-group__actions">
                  <Button variant="ghost" size="sm" iconLeft={<Pencil size={14} />} onClick={() => open(group)}>Editar</Button>
                  <Button variant="ghost" size="sm" iconLeft={<Trash2 size={14} />} onClick={() => remove(group)} disabled={busy}>Eliminar</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SlideOver isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Editar grupo' : 'Nuevo grupo'} description="Quien entra al grupo recibe enseguida los cursos que se comparten con él.">
        {editing && (
          <form className="team-groups__form" onSubmit={save}>
            <Input id="group-name" label="Nombre del grupo" maxLength={60} value={editing.name} placeholder="Ej.: Recursos Humanos" onChange={event => setEditing(current => ({ ...current, name: event.target.value }))} />
            <MultiSearchSelect
              label="Integrantes"
              placeholder="Busca por nombre, correo o cargo"
              options={people.map(person => ({ value: person.id, label: person.name, meta: [person.detail, person.email].filter(Boolean).join(' · '), icon: initials(person.name) }))}
              selected={editing.userIds}
              onChange={userIds => setEditing(current => ({ ...current, userIds }))}
              chipsLabel="Integrantes del grupo"
              emptyText="No hay personas activas con esa búsqueda."
              helperText={`${editing.userIds.length} ${editing.userIds.length === 1 ? 'persona elegida' : 'personas elegidas'}.`}
            />
            {formError && <p className="team-groups__error" role="alert">{formError}</p>}
            <div className="team-groups__form-actions">
              <Button variant="ghost" type="button" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" loading={busy} disabled={!name}>{editing.id ? 'Guardar cambios' : 'Crear grupo'}</Button>
            </div>
          </form>
        )}
      </SlideOver>
      {confirmDialog}
    </Card>
  );
}
