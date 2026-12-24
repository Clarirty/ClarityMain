import React, { Suspense, useMemo, useState } from 'react';
import { SectionBlock } from '@/components/layout';
import { Badge, Button, EmptyState, Tabs } from '@/components/ui';
import { LoadingState } from '@/components/feedback';
import { Select } from '@/components/form';
import { AlertCircle, AlertTriangle, CheckCircle2, CircleDashed, TrendingUp } from 'lucide-react';
import { useCompanyReport } from './report/useCompanyReport';
import { areaComparison, prioritiesFor, trendPoints } from './decisionData';
import DecisionRadar from './DecisionRadar';
import AreaPriorityAccordion from './AreaPriorityAccordion';
import ScopeFilter from './ScopeFilter';
import PersonJourney from './PersonJourney';
import DiagnosticTrendChart from '@/features/diagnostics/DiagnosticTrendChart/DiagnosticTrendChart';
import './Dashboard.css';

const ManagementReport = React.lazy(() => import('./report/ManagementReport'));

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
  const [view, setView] = useState('summary');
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

  let content;
  if (!report && error) content = <EmptyState variant="soft" icon={<AlertCircle size={28} />} title="No pudimos cargar el resumen" description={error.message} action={<Button variant="outline" onClick={retry}>Reintentar</Button>} />;
  else if (!report) content = <LoadingState label="Preparando el resumen de tu empresa…" />;
  else if (isSummary) content = <SummaryView report={report} loading={loading} scope={scope} />;
  else content = <Suspense fallback={<LoadingState label="Preparando el análisis detallado…" />}><ManagementReport report={report} loading={loading} /></Suspense>;

  return <div className="admin-dashboard">
    <header className="admin-dashboard__header">
      <div>
        <h1>Decisiones de aprendizaje</h1>
        <p>Brechas del equipo por área y cómo cambian entre diagnósticos.</p>
      </div>
      <Tabs tabs={VIEWS} activeTab={view} onChange={setView} size="sm" ariaLabel="Vista del resumen" />
    </header>

    {isSummary && <section className="admin-dashboard__filters" aria-label="Filtros">
      <Select label="Área" value={area} onChange={setArea} options={[{ value: '', label: 'Todas las áreas' }, ...(report?.filters?.areas || []).map(item => ({ value: item, label: item }))]} disabled={!report} />
      <Select label="Cargo" value={cargo} onChange={setCargo} options={[{ value: '', label: 'Todos los cargos' }, ...(report?.filters?.cargos || []).map(item => ({ value: item, label: item }))]} disabled={!report} />
      <div className="admin-dashboard__filter-scope"><ScopeFilter scope={scope} onChange={setScope} /></div>
      {hasFilters && <button type="button" className="admin-dashboard__clear" onClick={clearFilters}>Quitar filtros</button>}
    </section>}

    {error && report && <p className="admin-dashboard__error" role="alert">No pudimos actualizar los datos: {error.message} <button type="button" onClick={retry}>Reintentar</button></p>}
    {content}
  </div>;
}

function SummaryView({ report, loading, scope }) {
  const personId = scope?.type === 'person' ? scope.id : null;
  const selected = useMemo(() => (personId && report.people?.find(person => person.id === personId)) || null, [report, personId]);
  const rows = useMemo(() => areaComparison(report, selected), [report, selected]);
  const priorities = useMemo(() => prioritiesFor(report, selected), [report, selected]);
  const trend = useMemo(() => trendPoints(report, selected), [report, selected]);

  const threshold = report.threshold || 70;
  const weakestArea = report.areas?.find(area => Number.isFinite(area.current));
  const overdue = report.courses?.overdue || 0;
  const isGroup = scope?.type === 'group';
  const teamName = isGroup ? scope.label : 'Equipo completo';
  const average = isGroup ? 'Promedio del grupo' : 'Promedio del equipo';

  return <div className={`admin-dashboard__view${loading ? ' is-loading' : ''}`} aria-busy={loading}>
    {!selected && <TeamStatus report={report} threshold={threshold} />}

    <dl className="admin-dashboard__metrics" aria-label={`Indicadores de ${teamName}`}>
      <div><dt>Personas evaluadas</dt><dd>{report.summary.assessed}<small> de {report.summary.people}</small></dd></div>
      <div><dt>Con brechas</dt><dd>{report.summary.atRisk.count}<small> personas</small></dd></div>
      <div><dt>Área más baja</dt><dd className="admin-dashboard__metric-text">{weakestArea?.name || 'Sin datos'}{weakestArea && <small> · {weakestArea.current}%</small>}</dd></div>
      <div><dt>Cursos vencidos</dt><dd>{overdue}</dd></div>
    </dl>

    {personId && <PersonJourney personId={personId} />}

    <div className="admin-dashboard__visuals">
      <SectionBlock title="Mapa de brechas" className="admin-dashboard__block">
      <div className="admin-dashboard__panel admin-dashboard__radar">
        {(selected || isGroup) && <header className="admin-dashboard__panel-head">
          <div><h3>{selected ? selected.name : teamName}</h3><p>{selected ? `${selected.cargo} · ${selected.overall === null ? 'Sin diagnóstico' : `${selected.overall}% general`}` : `${report.summary.assessed} personas evaluadas`}</p></div>
        </header>}
        {rows.length ? <DecisionRadar rows={rows} personName={selected?.name} /> : <div className="admin-dashboard__no-data">{selected ? 'Esta persona aún no tiene áreas evaluadas.' : 'Aparecerá cuando completen sus diagnósticos.'}</div>}
        {rows.length > 0 && <div className="admin-dashboard__legend"><span><i className="is-current" />{selected ? selected.name : isGroup ? scope.label : 'Equipo'}</span>{selected && <span><i className="is-team" />{average}</span>}<small>Meta: {threshold}%</small></div>}
      </div>
      </SectionBlock>

      <SectionBlock title="Áreas con menor resultado" className="admin-dashboard__block">
      <div className="admin-dashboard__panel admin-dashboard__priorities">
        <header className="admin-dashboard__panel-head"><div><p>Abre un área para ver su punto más débil.</p></div></header>
        {priorities.length ? <AreaPriorityAccordion areas={priorities} person={selected} threshold={threshold} /> : <div className="admin-dashboard__no-data">Aún no hay competencias evaluadas.</div>}
        {!selected && priorities.length > 0 && <div className="admin-dashboard__legend"><span>{priorities.length} {priorities.length === 1 ? 'área evaluada' : 'áreas evaluadas'}, de la más baja a la más alta</span><small>Meta: {threshold}%</small></div>}
        {selected && <div className="admin-dashboard__person-facts"><span>{selected.gapsCount} {selected.gapsCount === 1 ? 'brecha' : 'brechas'}</span><span>{selected.courses?.overdue || 0} cursos vencidos</span><span>{selected.change === null ? 'Sin comparación anterior' : `${selected.change > 0 ? '+' : ''}${selected.change} puntos frente al anterior`}</span></div>}
      </div>
      </SectionBlock>
    </div>

    <SectionBlock title="Evolución entre diagnósticos">
    <div className="admin-dashboard__panel admin-dashboard__trend">
      <header className="admin-dashboard__panel-head"><div><h3>{selected ? `${selected.name} frente al ${isGroup ? 'grupo' : 'equipo'}` : `Resultado ${isGroup ? 'del grupo' : 'del equipo'} por diagnóstico`}</h3><p>{selected ? `Línea gris: ${average.toLocaleLowerCase('es')}.` : 'Promedio en el 1.º, 2.º y siguientes diagnósticos de cada persona.'}</p></div></header>
      {trend.length
        ? <DiagnosticTrendChart points={trend} primaryName={selected ? selected.name : isGroup ? scope.label : 'Equipo'} compareName={selected ? average : undefined} threshold={threshold} height={240} />
        : <div className="admin-dashboard__no-data">{selected ? 'Esta persona aún no ha completado diagnósticos.' : 'Aparecerá cuando completen sus diagnósticos.'}</div>}
      {trend.length === 1 && <p className="admin-dashboard__trend-note">Con el 2.º diagnóstico verás si sube o baja.</p>}
    </div>
    </SectionBlock>
  </div>;
}

/** Franja de arriba, como en la captura: una frase con el estado del equipo y la barra apilada por estado. */
function TeamStatus({ report, threshold }) {
  const people = report.people || [];
  const scored = people.filter(person => Number.isFinite(person.overall));
  const average = scored.length ? Math.round(scored.reduce((sum, person) => sum + person.overall, 0) / scored.length) : null;
  const total = report.summary.people || 0;
  const noDiagnostic = Math.max(0, total - (report.summary.assessed || 0));
  const attention = report.summary.atRisk?.count || 0;
  const inGoal = Math.min(Math.max(0, (report.summary.assessed || 0) - attention), scored.filter(person => person.overall >= threshold && !person.needsAttention).length);
  const improving = Math.max(0, (report.summary.assessed || 0) - attention - inGoal);
  const parts = [
    { key: 'goal', label: 'En meta', value: inGoal, variant: 'success', icon: CheckCircle2 },
    { key: 'improve', label: 'Por mejorar', value: improving, variant: 'warning', icon: TrendingUp },
    { key: 'attention', label: 'Requiere atención', value: attention, variant: 'danger', icon: AlertTriangle },
    { key: 'none', label: 'Sin diagnóstico', value: noDiagnostic, variant: 'neutral', icon: CircleDashed },
  ];
  if (!total) return null;
  const gap = average === null ? null : threshold - average;
  return <section className="admin-dashboard__status" aria-label="Estado del equipo">
    <h2>{average === null ? 'Tu equipo aún no tiene diagnósticos.' : gap > 0 ? `Tu equipo está en ${average}%, a ${gap} puntos de la meta.` : `Tu equipo está en ${average}%, sobre la meta de ${threshold}%.`} {attention > 0 && `${attention} ${attention === 1 ? 'persona requiere' : 'personas requieren'} atención.`}</h2>
    <div className="admin-dashboard__status-bar" aria-hidden="true">{parts.filter(part => part.value > 0).map(part => <span key={part.key} className={`is-${part.key}`} style={{ flexGrow: part.value }} />)}</div>
    <dl>{parts.map(part => { const Icon = part.icon; return <div key={part.key}><dt className="sr-only">{part.label}</dt><dd><strong>{part.value}</strong><Badge variant={part.variant}><Icon size={12} aria-hidden="true" /> {part.label}</Badge></dd></div>; })}</dl>
  </section>;
}
