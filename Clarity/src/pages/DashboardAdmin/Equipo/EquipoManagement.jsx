import React, { useEffect, useMemo, useState } from 'react';
import { Button, EmptyState, Tabs } from '@/components/ui';
import { Alert, LoadError, RowsSkeleton, TicketFormModal, useToast } from '@/components/feedback';
import { BookPlus, Download, Search, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '@/lib/apiRequest';
import { useInFlight } from '@/hooks/useInFlight';
import TeamGroups from './TeamGroups';
import MemberDrawer from './MemberDrawer';
import TeamDirectoryTable from './TeamDirectoryTable';
import AssignCourseDialog from './components/AssignCourseDialog';
import { describeAssignment } from './assignmentSummary';
import { downloadTeamCsv } from './teamCsv';
import { listGroups } from '@/features/groups/groupService';
import './EquipoManagement.css';

const VIEWS = [
  { id: 'people', label: 'Personas' },
  { id: 'groups', label: 'Grupos' },
];
// `?vista=grupos` abre directo los grupos (enlace desde «No listado» al compartir un curso).
const VIEW_PARAM = { grupos: 'groups' };

const FILTERS = [
  { id: 'all', label: 'Todos', matches: () => true },
  { id: 'attention', label: 'Requieren atención', matches: member => member.needsAttention },
  { id: 'overdue', label: 'Cursos vencidos', matches: member => member.courses.overdue > 0 },
  { id: 'pending', label: 'Diagnóstico pendiente', matches: member => member.diagnostic.pending },
];

export default function EquipoManagement() {
  const toast = useToast();
  const [members, setMembers] = useState(null);
  // Si la empresa capacita también a sus administradores, ellos reciben cursos como cualquier otra persona.
  const [adminsTrain, setAdminsTrain] = useState(false);
  // La racha de cada persona (user_id → racha). Es un extra: si no carga, la columna muestra "—".
  const [streaks, setStreaks] = useState(null);
  const [streaksError, setStreaksError] = useState(false);
  const [streaksKey, setStreaksKey] = useState(0);
  const [groups, setGroups] = useState(null);
  const [groupsError, setGroupsError] = useState(null);
  const [groupsKey, setGroupsKey] = useState(0);
  const [selected, setSelected] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [searchParams] = useSearchParams();
  const [view, setView] = useState(() => VIEW_PARAM[searchParams.get('vista')] || 'people');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [cargoDraft, setCargoDraft] = useState('');
  const [positions, setPositions] = useState([]);
  const [positionsError, setPositionsError] = useState(false);
  const [requestPosition, setRequestPosition] = useState(false);
  const { run: lock, busy: isSavingCargo } = useInFlight();
  // Asignar un curso: `null` cerrado; si no, las personas ya marcadas al abrir.
  const [assigning, setAssigning] = useState(() => (searchParams.get('asignar') === '1' ? [] : null));
  const [reloadKey, setReloadKey] = useState(0);

  // El equipo se vuelve a pedir después de asignar un curso, para ver los cursos nuevos de cada persona.
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/team', { signal: controller.signal })
      .then(data => { setMembers(data.members || []); setAdminsTrain(Boolean(data.adminsTrain)); })
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/positions', { signal: controller.signal })
      .then(data => setPositions(data.positions || []))
      .catch(cause => { if (cause.name !== 'AbortError') setPositionsError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/streak/team', { signal: controller.signal })
      .then(data => { setStreaks(new Map((data.members || []).map(item => [item.user_id, item]))); setStreaksError(false); })
      .catch(cause => { if (cause.name !== 'AbortError') setStreaksError(true); });
    return () => controller.abort();
  }, [streaksKey]);

  useEffect(() => {
    const controller = new AbortController();
    listGroups(controller.signal)
      .then(list => { setGroups(list); setGroupsError(null); })
      .catch(cause => { if (cause.name !== 'AbortError') setGroupsError(cause); });
    return () => controller.abort();
  }, [groupsKey]);

  const workers = useMemo(() => members || [], [members]);
  const activeFilter = FILTERS.find(item => item.id === filter) || FILTERS[0];
  const filtered = useMemo(() => workers
    .filter(activeFilter.matches)
    .filter(member => `${member.name} ${member.email} ${member.cargo}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))),
  [workers, activeFilter, query]);

  // Reciben cursos las personas activas con rol Usuario y, si la empresa lo decide, también los Admin.
  const canTrain = member => member.status === 'active' && (member.role === 'Usuario' || (adminsTrain && member.role === 'Admin'));
  const assignable = workers.filter(canTrain);
  const handleAssigned = result => {
    const { text, ok } = describeAssignment(result.summary);
    (ok ? toast.success : toast.error)(text);
    setAssigning(null);
    setSelected(new Set());
    setReloadKey(key => key + 1);
  };

  const toggleSelected = id => setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const chooseFilter = id => { setFilter(id); setPage(1); };
  const search = value => { setQuery(value); setPage(1); };
  const retry = () => { setError(null); setReloadKey(key => key + 1); };

  const openProfile = member => { setSelectedMember(member); setCargoDraft(member.cargo); };
  const saveCargo = event => {
    event.preventDefault();
    if (!selectedMember || !positions.some(position => position.name === cargoDraft)) return undefined;
    return lock(async () => {
      try {
        const updated = await apiRequest(`/company-profile/team/${selectedMember.id}/cargo`, { method: 'PATCH', body: { cargo: cargoDraft.trim() } });
        const apply = member => ({ ...member, cargo: updated.cargo, diagnostic: updated.reassessmentRequired ? { pending: true, reassessmentRequired: true, score: null, completedAt: null } : member.diagnostic, gaps: updated.reassessmentRequired ? [] : member.gaps, needsAttention: updated.reassessmentRequired || member.needsAttention });
        setMembers(current => current.map(member => member.id === updated.id ? apply(member) : member));
        setSelectedMember(current => apply(current));
        toast.success(updated.reassessmentRequired ? 'Cargo actualizado. Le enviaremos el diagnóstico del cargo nuevo.' : 'Cargo actualizado.');
      } catch (cause) { toast.error(cause.message || 'No pudimos actualizar el cargo.'); }
    }, 'cargo');
  };

  const header = actions => <header className="team-management__header">
    <div><h1>Equipo</h1><p>{workers.filter(member => member.status === 'active').length} personas activas · {workers.filter(member => member.needsAttention).length} requieren atención</p></div>
    {actions}
  </header>;

  if (error) return <div className="team-management">{header()}<LoadError title="No pudimos cargar esta sección" description={error.message} onRetry={retry} /></div>;
  if (!members) return <div className="team-management">{header()}<RowsSkeleton label="Cargando el equipo…" /></div>;

  const selectedIds = [...selected].filter(id => assignable.some(member => member.id === id));
  const filtering = Boolean(query) || filter !== 'all';

  return <div className="team-management">
    {header(view === 'people' && <div className="team-management__actions">
      <Button variant="outline" iconLeft={<Download size={16} />} onClick={() => downloadTeamCsv(filtered)} disabled={!filtered.length}>Exportar</Button>
      <Button variant="primary" iconLeft={<BookPlus size={16} />} onClick={() => setAssigning([])} disabled={!assignable.length}>Asignar curso</Button>
    </div>)}
    <div className="team-management__views">
      <Tabs variant="line" ariaLabel="Vistas del equipo" activeTab={view} onChange={setView}
        tabs={VIEWS.map(item => ({ ...item, count: item.id === 'people' ? workers.length : groups?.length }))} />
    </div>

    {view === 'people' ? <>
      {streaksError && <Alert variant="warning">No pudimos cargar las rachas. El resto del directorio sí está al día. <button type="button" className="team-management__retry" onClick={() => setStreaksKey(key => key + 1)}>Reintentar</button></Alert>}
      <section className="team-management__directory" aria-label="Directorio y prioridades">
        <div className="team-management__toolbar">
          <label className="team-management__search"><Search size={16} aria-hidden="true" /><input value={query} onChange={event => search(event.target.value)} placeholder="Buscar persona o cargo" aria-label="Buscar persona" /></label>
          <div className="team-management__filters" role="group" aria-label="Filtrar personas">
            {FILTERS.map(item => <button type="button" key={item.id} className={filter === item.id ? 'is-active' : ''} aria-pressed={filter === item.id} onClick={() => chooseFilter(item.id)}>{item.label}<span>{workers.filter(item.matches).length}</span></button>)}
          </div>
        </div>
        {selectedIds.length > 0 && <div className="team-management__selection" role="status">
          <span>{selectedIds.length} {selectedIds.length === 1 ? 'seleccionada' : 'seleccionadas'}</span>
          <Button size="sm" onClick={() => setAssigning(selectedIds)}>Asignar curso</Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>Quitar selección</Button>
        </div>}
        {!filtered.length ? <EmptyState icon={<Users size={24} />} title={filtering ? 'No encontramos personas' : 'Aún no hay personas'} description={filtering ? 'Prueba con otra búsqueda o filtro.' : 'Cuando se incorporen a la empresa, aparecerán aquí.'} />
          : <TeamDirectoryTable members={filtered} streaks={streaks} onOpen={openProfile} canSelect={canTrain} selected={selected} onToggle={toggleSelected} onAssign={id => setAssigning([id])} page={page} onPageChange={setPage} />}
      </section>
    </> : <TeamGroups members={workers} groups={groups} setGroups={setGroups} error={groupsError} onRetry={() => { setGroupsError(null); setGroupsKey(key => key + 1); }} canTrain={canTrain} onAssign={setAssigning} />}

    <MemberDrawer member={selectedMember} onClose={() => setSelectedMember(null)} streak={streaks?.get(selectedMember?.id)} positions={positions} positionsError={positionsError}
      cargoDraft={cargoDraft} onCargoChange={setCargoDraft} onSaveCargo={saveCargo} saving={isSavingCargo} onRequestPosition={() => setRequestPosition(true)}
      canAssign={Boolean(selectedMember) && canTrain(selectedMember)} onAssign={() => setAssigning([selectedMember.id])} />
    {assigning && <AssignCourseDialog people={assignable} initialUserIds={assigning} onClose={() => setAssigning(null)} onAssigned={handleAssigned} />}
    {requestPosition && <TicketFormModal isOpen onClose={() => setRequestPosition(false)} initialData={{ title: 'Solicitar nuevo cargo', description: `Necesitamos agregar un cargo al catálogo de ${selectedMember?.name || 'la empresa'}. Cargo solicitado: ` }} />}
  </div>;
}
