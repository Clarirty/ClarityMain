import React, { useMemo, useState } from 'react';
import { ChartNoAxesCombined, ClipboardList, Grid3X3, Layers, Users } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';
import SummaryCards from './SummaryCards';
import ImpactStrip from './ImpactStrip';
import WorkersAuditTable from './WorkersAuditTable';
import WorkerAuditDrawer from './WorkerAuditDrawer';
import AreasPanel from './AreasPanel';
import ChangesPanel from './ChangesPanel';
import CargoTable from './CargoTable';
import SkillsHeatmap from './SkillsHeatmap';
import './report.css';
import './audit.css';

const VIEW_TABS = [
  { key: 'overview', label: 'Panorama', icon: ChartNoAxesCombined },
  { key: 'audit', label: 'Personas', icon: Users },
  { key: 'areas', label: 'Áreas y cambios', icon: Layers },
  { key: 'heatmap', label: 'Mapa de competencias', icon: Grid3X3 },
];

const AREA_TABS = [
  { key: 'area', label: 'Por área' },
  { key: 'cargo', label: 'Por cargo' },
  { key: 'changes', label: 'Cambios' },
];

/**
 * Informe de gestión y auditoría central: resume el impacto real en el equipo,
 * permite auditar uno a uno a 100+ trabajadores con trazabilidad y explorar
 * áreas, cargos y mapa de competencias. Recibe el informe ya filtrado: los
 * filtros (grupo o persona, cargo y área) están arriba, en la barra del Resumen.
 */
export default function ManagementReport({ report, loading = false, hasFilters = false, onClearFilters, auditStatus = 'all', onAuditStatusChange, activeView: controlledView, onViewChange }) {
  const [internalView, setInternalView] = useState('overview');
  const [areaView, setAreaView] = useState('area');
  const [internalAuditStatus, setInternalAuditStatus] = useState(auditStatus);
  const [selectedPersonId, setSelectedPersonId] = useState(null);
  const activeView = controlledView ?? internalView;
  const setActiveView = onViewChange ?? setInternalView;
  const currentAuditStatus = onAuditStatusChange ? auditStatus : internalAuditStatus;
  const handleAuditStatus = onAuditStatusChange ?? setInternalAuditStatus;

  const selectedPerson = useMemo(
    () => (report?.people || []).find(item => item.id === selectedPersonId) || null,
    [report, selectedPersonId]
  );

  const { summary } = report;
  const peopleList = report.people || [];

  return (
    <section className="management-report" aria-label="Informe de gestión" aria-busy={loading}>
      <div className={`mr-body${loading ? ' is-loading' : ''}`}>
        {summary.people === 0 ? (
          <EmptyState
            variant="soft"
            icon={<ClipboardList size={28} />}
            title="No hay personas con estos filtros"
            description="Prueba con otro grupo, cargo o área."
            action={hasFilters && onClearFilters ? <Button variant="outline" onClick={onClearFilters}>Quitar filtros</Button> : null}
          />
        ) : (
          <>
            <nav className="mr-view-tabs" aria-label="Vistas de auditoría">
              {VIEW_TABS.map(({ key, label, icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={activeView === key}
                  className={`mr-view-tab${activeView === key ? ' is-active' : ''}`}
                  onClick={() => setActiveView(key)}
                >
                  {React.createElement(icon, { size: 15, 'aria-hidden': true })}
                  <span>{label}</span>
                  {key === 'audit' && <b>{peopleList.length}</b>}
                </button>
              ))}
            </nav>

            {activeView === 'overview' && <div className="mr-overview"><SummaryCards report={report} /><ImpactStrip report={report} /></div>}

            {activeView === 'audit' && (
              <WorkersAuditTable
                people={peopleList}
                statusFilter={currentAuditStatus}
                onStatusChange={handleAuditStatus}
                onSelectPerson={item => setSelectedPersonId(item.id)}
              />
            )}

            {activeView === 'areas' && (
              summary.assessed === 0 ? (
                <EmptyState
                  variant="soft"
                  icon={<ClipboardList size={28} />}
                  title="Aún no hay diagnósticos completados"
                  description="Cuando las personas de tu empresa respondan su diagnóstico, aquí verás el detalle por áreas, cargos y cambios."
                />
              ) : (
                <div className="mr-areas-layout">
                  <nav className="mr-area-tabs" aria-label="Detalle de áreas y cambios">
                    {AREA_TABS.map(tab => <button key={tab.key} type="button" aria-pressed={areaView === tab.key} className={areaView === tab.key ? 'is-active' : ''} onClick={() => setAreaView(tab.key)}>{tab.label}</button>)}
                  </nav>
                  {areaView === 'area' && <AreasPanel areas={report.areas} />}
                  {areaView === 'cargo' && <CargoTable cargos={report.cargos} />}
                  {areaView === 'changes' && <ChangesPanel movers={report.movers} repeaters={summary.average.repeaters} />}
                </div>
              )
            )}

            {activeView === 'heatmap' && (
              <SkillsHeatmap
                matrix={report.matrix}
                areas={report.areas}
                summary={summary}
                onSelectPersonId={setSelectedPersonId}
              />
            )}
          </>
        )}
      </div>

      <WorkerAuditDrawer
        person={selectedPerson}
        onClose={() => setSelectedPersonId(null)}
      />
    </section>
  );
}
