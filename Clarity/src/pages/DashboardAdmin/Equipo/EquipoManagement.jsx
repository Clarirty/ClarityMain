import React, { useEffect, useMemo, useState } from 'react';
import { SectionHeader } from '@/components/layout';
import { Button, Card, EmptyState, SlideOver } from '@/components/ui';
import { LoadingState, TicketFormModal, useToast } from '@/components/feedback';
import { Select } from '@/components/form';
import { AlertCircle, BookPlus, Search, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '@/lib/apiRequest';
import { useInFlight } from '@/hooks/useInFlight';
import TeamGroups from './TeamGroups';
import { MemberStreakCard } from './MemberStreak';
import TeamDirectoryTable from './TeamDirectoryTable';
import AssignCourseDialog from './components/AssignCourseDialog';
import { describeAssignment } from './assignmentSummary';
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

const reasonFor = member => {
  if (member.courses.overdue > 0) return `${member.courses.overdue} curso(s) vencido(s)`;
  if (member.diagnostic.pending) return 'Diagnóstico pendiente';
  if (member.gaps?.length) return `${member.gaps.length} competencia(s) por reforzar`;
  return 'Al día';
};

export default function EquipoManagement() {
  const toast = useToast();
  const [members, setMembers] = useState(null);
  // Si la empresa capacita también a sus administradores, ellos reciben cursos como cualquier otra persona.
  const [adminsTrain, setAdminsTrain] = useState(false);
  // La racha de cada persona (user_id → racha). Es un extra: si no carga, la columna muestra "—".
  const [streaks, setStreaks] = useState(null);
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
  const [assigning, setAssigning] = useState(null);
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
    apiRequest('/streak/team', { signal: controller.signal })
      .then(data => setStreaks(new Map((data.members || []).map(item => [item.user_id, item]))))
      .catch(() => {});
    return () => controller.abort();
  }, []);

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
    setReloadKey(key => key + 1);
  };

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

  if (error) return <EmptyState icon={<AlertCircle size={28} />} title="No pudimos cargar tu equipo" description={error.message} />;
  if (!members) return <LoadingState label="Cargando el equipo…" />;

  return <div className="team-management">
    {/* El selector de vista va a la derecha del encabezado, en el espacio libre junto al título. */}
    <SectionHeader badge="Tu organización" title="Equipo" subtitle="Las personas de tu empresa y los grupos en que las organizas. Sus resultados están en Resumen." actions={<div className="team-management__views" role="tablist" aria-label="Vistas del equipo">
      {VIEWS.map(item => <button key={item.id} type="button" role="tab" aria-selected={view === item.id} className={view === item.id ? 'is-active' : ''} onClick={() => setView(item.id)}>{item.label}</button>)}
    </div>} />

    {view === 'people' ? <Card className="team-management__directory">
      <div className="team-management__toolbar">
        <div><h2>Directorio y prioridades</h2><p>{workers.filter(member => member.status === 'active').length} personas activas · {workers.filter(member => member.needsAttention).length} requieren atención</p></div>
        <Button variant="primary" size="sm" iconLeft={<BookPlus size={16} />} onClick={() => setAssigning([])} disabled={!assignable.length}>Asignar curso</Button>
        <label className="team-management__search"><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nombre, correo o cargo" /></label>
      </div>
      <div className="team-management__filters" role="group" aria-label="Filtrar personas">
        {FILTERS.map(item => <button type="button" key={item.id} className={filter === item.id ? 'is-active' : ''} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}<span>{workers.filter(item.matches).length}</span></button>)}
      </div>
      {!filtered.length ? <EmptyState variant="soft" icon={<Users size={28} />} title={query || filter !== 'all' ? 'No encontramos personas' : 'Aún no hay personas'} description={query || filter !== 'all' ? 'Prueba con otra búsqueda o filtro.' : 'Cuando se incorporen a la empresa, aparecerán aquí.'} />
        : <TeamDirectoryTable members={filtered} streaks={streaks} onOpen={openProfile} reasonFor={reasonFor} />}
    </Card> : <TeamGroups members={workers} />}

    <SlideOver isOpen={Boolean(selectedMember)} onClose={() => setSelectedMember(null)} title={selectedMember?.name || 'Persona'} description={selectedMember ? `${selectedMember.cargo} · ${selectedMember.role === 'Admin' ? 'Administración' : 'Trabajador'}` : undefined}>
      {selectedMember && <div className="team-profile">
        <div className="team-profile__summary"><span className="team-member__avatar">{selectedMember.name.slice(0, 2).toUpperCase()}</span><div><strong>{selectedMember.email}</strong><span>{reasonFor(selectedMember)}</span></div></div>
        <Card><h3>Datos del perfil</h3><form className="team-profile__cargo" onSubmit={saveCargo}><Select label="Cargo" value={positions.some(position => position.name === cargoDraft) ? cargoDraft : ''} onChange={setCargoDraft} placeholder="Selecciona un cargo" options={positions.map(position => ({ value: position.name, label: position.name }))} disabled={isSavingCargo || positionsError} /><p>{positionsError ? 'No pudimos cargar los cargos. Vuelve a abrir Equipo.' : 'Elige un cargo del catálogo aprobado para tu empresa.'}</p><div className="team-profile__cargo-actions"><button type="submit" disabled={isSavingCargo || !positions.some(position => position.name === cargoDraft) || cargoDraft === selectedMember.cargo}>{isSavingCargo ? 'Guardando…' : 'Guardar cargo'}</button><button type="button" className="is-secondary" onClick={() => setRequestPosition(true)}>Solicitar otro cargo</button></div></form>{selectedMember.diagnostic.reassessmentRequired && <p className="team-profile__reassessment">El diagnóstico anterior corresponde a otro cargo. Se necesita una nueva evaluación de habilidades.</p>}</Card>
        <Card><h3>Actividad de aprendizaje</h3>{canTrain(selectedMember) && <Button variant="outline" size="sm" iconLeft={<BookPlus size={16} />} onClick={() => setAssigning([selectedMember.id])}>Asignarle un curso</Button>}<dl><div><dt>Cursos completados</dt><dd>{selectedMember.courses.completed}/{selectedMember.courses.total}</dd></div><div><dt>En curso</dt><dd>{selectedMember.courses.active}</dd></div><div><dt>Vencidos</dt><dd>{selectedMember.courses.overdue}</dd></div><div><dt>Diagnóstico</dt><dd>{selectedMember.diagnostic.pending ? 'Pendiente' : selectedMember.diagnostic.score === null ? 'Sin resultado' : `${selectedMember.diagnostic.score}%`}</dd></div></dl></Card>
        <Card><h3>Competencias a reforzar</h3>{selectedMember.gaps?.length ? <div className="team-profile__skills">{selectedMember.gaps.map(skill => <span key={skill.id}>{skill.name}<b>{skill.score}%</b></span>)}</div> : <p>Con la información diagnóstica disponible, no hay competencias por debajo del umbral de refuerzo.</p>}</Card>
        <MemberStreakCard memberId={selectedMember.id} />
      </div>}
    </SlideOver>
    {assigning && <AssignCourseDialog people={assignable} initialUserIds={assigning} onClose={() => setAssigning(null)} onAssigned={handleAssigned} />}
    {requestPosition && <TicketFormModal isOpen onClose={() => setRequestPosition(false)} initialData={{ title: 'Solicitar nuevo cargo', description: `Necesitamos agregar un cargo al catálogo de ${selectedMember?.name || 'la empresa'}. Cargo solicitado: ` }} />}
  </div>;
}
