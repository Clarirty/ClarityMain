import React, { Suspense, useContext, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionBlock } from '@/components/layout';
import { Avatar, Button, EmptyState, Tabs } from '@/components/ui';
import { LoadError, RowsSkeleton } from '@/components/feedback';
import { Select } from '@/components/form';
import { AlertTriangle, ClipboardCheck, Printer, X } from 'lucide-react';
import { AuthContext } from '@/auth/context';
import { formatDate } from '@/lib/formatDate';
import { useCompanyReport } from './report/useCompanyReport';
import StatusBadge from './report/StatusBadge';
import { evolutionRows, latestExamDate, nextActions, personStatus, statusBuckets, teamAverage } from './report/metrics';
import { areaComparison, prioritiesFor } from './decisionData';
import DecisionRadar from './DecisionRadar';
import AreaPriorityAccordion from './AreaPriorityAccordion';
import EvolutionChart from './EvolutionChart';
import NextActions from './NextActions';
import ScopeFilter from './ScopeFilter';
import PersonJourney from './PersonJourney';
import './Dashboard.css';

const ManagementReport = React.lazy(() => import('./report/ManagementReport'));
const ReportPrintDialog = React.lazy(() => import('./report/ReportPrintDialog'));

const VIEWS = [
  { id: 'summary', label: 'Resumen' },
  { id: 'detail', label: 'Detallado' },
];

/**
 * Resumen del admin: todas las gráficas del equipo en un lugar. Arriba se elige la vista (Resumen o Detallado).
 * En Resumen hay una barra de filtros: de quién ver los resultados (todo el equipo, un grupo o una persona), el cargo
 * y el área; con una persona aparece su antes y después. Detallado no la muestra porque tiene sus propias búsquedas
 * por pestaña: siempre ve a todo el equipo y, al volver a Resumen, los filtros siguen como estaban.
 */
export default function Dashboard() {
  const user = useContext(AuthContext)?.user;
  const navigate = useNavigate();
  const [view, setView] = useState('summary');
  const [detailView, setDetailView] = useState('overview');
  const [auditStatus, setAuditStatus] = useState('all');
  const [printing, setPrinting] = useState(false);
  const [scope, setScope] = useState(null);
  const [cargo, setCargo] = useState('');
  const [area, setArea] = useState('');
  const isSummary = view === 'summary';
  // Los filtros solo valen en Resumen; ahí la persona se compara contra el equipo (el informe es del equipo).
  const { report, error, loading, retry } = useCompanyReport(isSummary
    ? { person: '', cargo, area, group: scope?.type === 'group' ? scope.id : '' }
    : { person: '', cargo: '', area: '', group: '' });
  const hasFilters = Boolean(scope || cargo || area);
  const clearFilters = () => { setScope(null); setCargo(''); setArea(''); };
  const lastDate = report ? latestExamDate(report) : null;
  const company = user?.company;
  const empty = Boolean(report) && !hasFilters && report.summary.assessed === 0;

  const openDetail = (tab, status) => {
    setView('detail');
    setDetailView(tab);
    if (status) setAuditStatus(status);
  };
  const act = action => {
    if (action === 'who') openDetail('audit', 'none');
    else navigate(action === 'assign' ? '/admin/equipo?asignar=1' : '/admin/equipo');
  };

  let content;
  if (!report && error) content = <LoadError title="No pudimos cargar el resumen" description={error.message} onRetry={retry} />;
  else if (!report) content = <RowsSkeleton label="Preparando el resumen de tu empresa…" rows={8} />;
  else if (empty) content = <div className="admin-dashboard__panel"><EmptyState icon={<ClipboardCheck size={24} />} title="Aún no hay diagnósticos" description={`El Resumen se llena cuando las personas respondan. Van 0 de ${report.summary.people}.`} action={<Button onClick={() => navigate('/admin/equipo')}>Ir a Equipo</Button>} /></div>;
  else if (isSummary) content = <SummaryView report={report} loading={loading} scope={scope} onAction={act} onOpenArea={() => openDetail('areas')} />;
  else content = <Suspense fallback={<RowsSkeleton label="Preparando el análisis detallado…" />}>
    <ManagementReport report={report} loading={loading} onAssign={() => act('assign')} activeView={detailView} onViewChange={setDetailView} auditStatus={auditStatus} onAuditStatusChange={setAuditStatus} />
  </Suspense>;

  return <div className="admin-dashboard">
    <header className="admin-dashboard__header">
      <div>
        <h1>Decisiones de aprendizaje</h1>
        <p>{[company, lastDate && `diagnóstico del ${formatDate(lastDate)}`].filter(Boolean).join(' · ') || 'Brechas del equipo por área y cómo cambian entre diagnósticos.'}</p>
      </div>
      {!empty && <div className="admin-dashboard__header-actions">
        <Tabs tabs={VIEWS} activeTab={view} onChange={setView} size="sm" ariaLabel="Vista del resumen" />
        <Button variant="secondary" iconLeft={<Printer size={14} />} onClick={() => setPrinting(true)} disabled={!report}>Exportar informe</Button>
      </div>}
    </header>

    {isSummary && !empty && <section className="admin-dashboard__filters" aria-label="Filtros">
      <Select label="Área" value={area} onChange={setArea} options={[{ value: '', label: 'Todas las áreas' }, ...(report?.filters?.areas || []).map(item => ({ value: item, label: item }))]} disabled={!report} />
      <Select label="Cargo" value={cargo} onChange={setCargo} options={[{ value: '', label: 'Todos los cargos' }, ...(report?.filters?.cargos || []).map(item => ({ value: item, label: item }))]} disabled={!report} />
      <div className="admin-dashboard__filter-scope"><ScopeFilter scope={scope} onChange={setScope} /></div>
    </section>}

    {isSummary && hasFilters && <div className="admin-dashboard__active">
      <span>Filtros activos</span>
      {area && <FilterChip label={`Área: ${area}`} onRemove={() => setArea('')} />}
      {cargo && <FilterChip label={`Cargo: ${cargo}`} onRemove={() => setCargo('')} />}
      {scope && <FilterChip label={`${scope.type === 'group' ? 'Grupo' : 'Persona'}: ${scope.label}`} onRemove={() => setScope(null)} />}
      <button type="button" className="admin-dashboard__clear" onClick={clearFilters}>Limpiar</button>
    </div>}

    {error && report && <div className="admin-dashboard__error" role="alert">
      <AlertTriangle size={16} aria-hidden="true" />
      <p><strong>No pudimos actualizar los datos</strong>{error.message}</p>
      <Button variant="secondary" size="sm" onClick={retry}>Reintentar</Button>
    </div>}
    {content}
    {printing && report && <Suspense fallback={null}><ReportPrintDialog report={report} company={company} author={user?.full_name} onClose={() => setPrinting(false)} /></Suspense>}
  </div>;
}

function FilterChip({ label, onRemove }) {
  return <button type="button" className="admin-dashboard__chip" onClick={onRemove} aria-label={`Quitar filtro ${label}`}>{label}<X size={12} aria-hidden="true" /></button>;
}

function SummaryView({ report, loading, scope, onAction, onOpenArea }) {
  const personId = scope?.type === 'person' ? scope.id : null;
  const selected = useMemo(() => (personId && report.people?.find(person => person.id === personId)) || null, [report, personId]);
  const rows = useMemo(() => areaComparison(report, selected), [report, selected]);
  const priorities = useMemo(() => prioritiesFor(report, selected), [report, selected]);
  const evolution = useMemo(() => evolutionRows(report, selected), [report, selected]);
  const actions = useMemo(() => nextActions(report, selected), [report, selected]);

  const threshold = report.threshold || 70;
  const isGroup = scope?.type === 'group';
  const teamName = isGroup ? scope.label : 'Todo el equipo';
  const average = teamAverage(report);
  const courses = report.courses || {};

  return <div className={`admin-dashboard__view${loading ? ' is-loading' : ''}`} aria-busy={loading}>
    {selected ? <PersonStatus person={selected} threshold={threshold} /> : <>
      <TeamStatus report={report} threshold={threshold} />
      <dl className="admin-dashboard__metrics" aria-label={`Indicadores de ${teamName}`}>
        <div><dt>Promedio / meta</dt><dd>{average === null ? '—' : `${average}%`} / {threshold}%</dd></div>
        <div><dt>Personas con diagnóstico</dt><dd>{report.summary.assessed} de {report.summary.people}</dd></div>
        <div><dt>Cursos completados</dt><dd>{courses.completed ?? '—'}</dd></div>
        <div><dt>Tasa de finalización</dt><dd>{courses.completionRate === null || courses.completionRate === undefined ? '—' : `${courses.completionRate}%`}</dd></div>
      </dl>
    </>}

    {actions.length > 0 && <SectionBlock title="Qué hacer ahora"><NextActions actions={actions} onAction={onAction} /></SectionBlock>}

    {personId && <PersonJourney personId={personId} />}

    <div className="admin-dashboard__visuals">
      <SectionBlock title="Mapa de brechas" className="admin-dashboard__block">
        <div className="admin-dashboard__panel admin-dashboard__radar">
          {(selected || isGroup) && <header className="admin-dashboard__panel-head">
            <div><h3>{selected ? selected.name : teamName}</h3><p>{selected ? `${selected.cargo} · ${selected.overall === null ? 'Sin diagnóstico' : `${selected.overall}% general`}` : `${report.summary.assessed} personas evaluadas`}</p></div>
          </header>}
          {rows.length
            ? <DecisionRadar rows={rows} personName={selected?.name} teamName={teamName} threshold={threshold} />
            : <div className="admin-dashboard__no-data">{selected ? 'Esta persona aún no tiene áreas evaluadas.' : 'Aparecerá cuando completen sus diagnósticos.'}</div>}
        </div>
      </SectionBlock>

      <SectionBlock title="Áreas con menor resultado" className="admin-dashboard__block">
        <div className="admin-dashboard__panel admin-dashboard__priorities">
          {priorities.length
            ? <AreaPriorityAccordion areas={priorities} person={selected} threshold={threshold} onOpenArea={selected ? undefined : onOpenArea} />
            : <div className="admin-dashboard__no-data">Aún no hay competencias evaluadas.</div>}
          {!selected && priorities.length > 0 && <div className="admin-dashboard__legend"><span>{priorities.length} {priorities.length === 1 ? 'área evaluada' : 'áreas evaluadas'}, de la más baja a la más alta</span></div>}
          {selected && <div className="admin-dashboard__person-facts"><span>{selected.gapsCount} {selected.gapsCount === 1 ? 'brecha' : 'brechas'}</span><span>{selected.courses?.overdue || 0} cursos vencidos</span><span>{selected.change === null || selected.change === undefined ? 'Sin comparación anterior' : `${selected.change > 0 ? '+' : ''}${selected.change} puntos frente al anterior`}</span></div>}
        </div>
      </SectionBlock>
    </div>

    <SectionBlock title="Evolución entre diagnósticos">
      <div className="admin-dashboard__panel admin-dashboard__trend">
        {evolution.length
          ? <EvolutionChart rows={evolution} teamName={isGroup ? scope.label : 'Equipo'} personName={selected?.name} repeaters={selected ? 0 : report.summary.average?.repeaters} />
          : <div className="admin-dashboard__no-data">{selected ? 'Esta persona aún no ha completado diagnósticos.' : 'Aparecerá cuando completen sus diagnósticos.'}</div>}
      </div>
    </SectionBlock>
  </div>;
}

/** Con una persona elegida: quién es, su estado y una frase con su resultado. */
function PersonStatus({ person, threshold }) {
  const status = personStatus(person, threshold);
  return <section className="admin-dashboard__status admin-dashboard__status--person" aria-label={`Estado de ${person.name}`}>
    <div className="admin-dashboard__person">
      <Avatar name={person.name} size="sm" />
      <div><strong>{person.name}</strong><small>{person.cargo}</small></div>
      <StatusBadge status={status.key} label={status.label} />
    </div>
    <h2>{person.overall === null ? `${person.name} aún no tiene diagnóstico.` : `${person.name} está en ${person.overall}%; la meta es ${threshold}%.`}</h2>
  </section>;
}

/** Franja de arriba, como en la captura: una frase con el estado del equipo y la barra apilada por estado. */
function TeamStatus({ report, threshold }) {
  const buckets = statusBuckets(report);
  const average = teamAverage(report);
  const parts = [
    { key: 'goal', label: 'En meta' },
    { key: 'improve', label: 'Por mejorar' },
    { key: 'attention', label: 'Requiere atención' },
    { key: 'none', label: 'Sin diagnóstico' },
  ].map(part => ({ ...part, value: buckets[part.key] }));
  if (!buckets.total) return null;
  const gap = average === null ? null : threshold - average;
  const attention = buckets.attention;
  return <section className="admin-dashboard__status" aria-label="Estado del equipo">
    <h2>{average === null ? 'Tu equipo aún no tiene diagnósticos.' : gap > 0 ? `Tu equipo está en ${average}%, a ${gap} ${gap === 1 ? 'punto' : 'puntos'} de la meta.` : `Tu equipo está en ${average}%, sobre la meta de ${threshold}%.`} {attention > 0 && `${attention} ${attention === 1 ? 'persona requiere' : 'personas requieren'} atención.`}</h2>
    <div className="admin-dashboard__status-bar" aria-hidden="true">{parts.filter(part => part.value > 0).map(part => <span key={part.key} className={`is-${part.key}`} style={{ flexGrow: part.value }} />)}</div>
    <dl>{parts.map(part => <div key={part.key}><dt className="sr-only">{part.label}</dt><dd><strong>{part.value}</strong><StatusBadge status={part.key} label={part.label} /></dd></div>)}</dl>
  </section>;
}
