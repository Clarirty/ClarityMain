import React, { useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Button, EmptyState, Tabs } from '@/components/ui';
import SummaryCards from './SummaryCards';
import ImpactStrip from './ImpactStrip';
import DecisionTable from './DecisionTable';
import WorkersAuditTable from './WorkersAuditTable';
import WorkerAuditDrawer from './WorkerAuditDrawer';
import AreasPanel from './AreasPanel';
import ChangesPanel from './ChangesPanel';
import CargoTable from './CargoTable';
import SkillsHeatmap from './SkillsHeatmap';
import './report.css';

const VIEW_TABS = [
  { id: 'overview', label: 'Panorama' },
  { id: 'audit', label: 'Personas' },
  { id: 'areas', label: 'Áreas y cambios' },
  { id: 'heatmap', label: 'Mapa de competencias' },
];

const AREA_TABS = [
  { id: 'area', label: 'Por área' },
  { id: 'cargo', label: 'Por cargo' },
  { id: 'changes', label: 'Cambios' },
];

/**
 * Informe de gestión y auditoría central: resume el impacto real en el equipo,
 * permite auditar uno a uno a 100+ trabajadores con trazabilidad y explorar
 * áreas, cargos y mapa de competencias. Recibe el informe ya filtrado: los
 * filtros (grupo o persona, cargo y área) están arriba, en la barra del Resumen.
 */
export default function ManagementReport({ report, loading = false, hasFilters = false, onClearFilters, auditStatus = 'all', onAuditStatusChange, activeView: controlledView, onViewChange, onAssign }) {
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
            icon={<ClipboardList size={24} />}
            title="No hay personas con estos filtros"
            description="Prueba con otro grupo, cargo o área."
            action={hasFilters && onClearFilters ? <Button variant="outline" onClick={onClearFilters}>Quitar filtros</Button> : null}
          />
        ) : (
          <>
            <h2 className="mr-title">Informe de gestión</h2>
            <Tabs tabs={VIEW_TABS} activeTab={activeView} onChange={setActiveView} variant="line" ariaLabel="Vistas de auditoría" />

            {activeView === 'overview' && <div className="mr-overview"><SummaryCards report={report} /><ImpactStrip report={report} /><DecisionTable report={report} onAssign={onAssign} /></div>}

            {activeView === 'audit' && (
              <WorkersAuditTable
                people={peopleList}
                threshold={report.threshold}
                statusFilter={currentAuditStatus}
                onStatusChange={handleAuditStatus}
                onSelectPerson={item => setSelectedPersonId(item.id)}
              />
            )}

            {activeView === 'areas' && (
              summary.assessed === 0 ? (
                <EmptyState
                  variant="soft"
                  icon={<ClipboardList size={24} />}
                  title="Aún no hay diagnósticos completados"
                  description="Cuando las personas de tu empresa respondan su diagnóstico, aquí verás el detalle por áreas, cargos y cambios."
                />
              ) : (
                <div className="mr-areas-layout">
                  <div className="mr-seg"><Tabs tabs={AREA_TABS} activeTab={areaView} onChange={setAreaView} size="sm" ariaLabel="Detalle de áreas y cambios" /></div>
                  {areaView === 'area' && <AreasPanel areas={report.areas} people={peopleList} threshold={report.threshold} />}
                  {areaView === 'cargo' && <CargoTable cargos={report.cargos} people={peopleList} threshold={report.threshold} />}
                  {areaView === 'changes' && <ChangesPanel report={report} />}
                </div>
              )
            )}

            {activeView === 'heatmap' && (
              <SkillsHeatmap
                matrix={report.matrix}
                areas={report.areas}
                threshold={report.threshold}
                onSelectPersonId={setSelectedPersonId}
              />
            )}
          </>
        )}
      </div>

      <WorkerAuditDrawer
        person={selectedPerson}
        threshold={report.threshold}
        onAssign={onAssign}
        onClose={() => setSelectedPersonId(null)}
      />
    </section>
  );
}
