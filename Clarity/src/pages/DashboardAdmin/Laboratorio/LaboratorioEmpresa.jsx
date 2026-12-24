import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, Info, Search } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';
import { LoadError, RowsSkeleton, TicketFormModal } from '@/components/feedback';
import { apiRequest } from '@/lib/apiRequest';
import { apiFetch, ApiError } from '@/lib/apiClient';
import { downloadPdf } from '@/features/laboratory/downloadPdf';
import FichaCard from './FichaCard';
import FichaDrawer from './FichaDrawer';
import './LaboratorioEmpresa.css';

export default function LaboratorioEmpresa() {
  const navigate = useNavigate();
  const [fichas, setFichas] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [downloadError, setDownloadError] = useState('');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/laboratory', { signal: controller.signal })
      .then(data => setFichas(data.fichas || []))
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, [reloadKey]);

  const filtered = useMemo(() => (fichas || []).filter(ficha =>
    `${ficha.jobTitle} ${ficha.user?.full_name} ${ficha.user?.email}`.toLocaleLowerCase('es')
      .includes(query.trim().toLocaleLowerCase('es'))
  ), [fichas, query]);

  const openFicha = ficha => { setDownloadError(''); setSelected(ficha); };
  const retry = () => { setError(null); setReloadKey(key => key + 1); };

  const downloadReport = async examId => {
    setDownloadError('');
    try {
      const response = await apiFetch(`/company-profile/laboratory/versions/${examId}/report`);
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new ApiError(data?.error || 'No pudimos descargar el informe.', { status: response.status });
      }
      const disposition = response.headers.get('Content-Disposition') || '';
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || `examen-diagnostico-${examId}.pdf`;
      downloadPdf({ filename, blob: await response.blob() });
    } catch (cause) { setDownloadError(cause.message); }
  };

  const header = <header className="company-lab__header">
    <h1>Laboratorio</h1>
    <p>Fichas de diagnóstico de tu empresa · solo consulta y descarga</p>
  </header>;

  if (error) return <div className="company-lab">{header}<LoadError title="No pudimos cargar esta sección" description={error.message} onRetry={retry} /></div>;
  if (!fichas) return <div className="company-lab">{header}<RowsSkeleton label="Cargando las evaluaciones de tu empresa…" /></div>;

  return <div className="company-lab">
    {header}
    {!fichas.length
      ? <div className="company-lab__empty"><EmptyState icon={<FlaskConical size={24} />} title="Aún no tienes fichas diagnósticas" description="Pide la primera evaluación al equipo de Clarity." action={<Button size="sm" onClick={() => navigate('/admin/soporte')}>Ir a Soporte</Button>} /></div>
      : <>
        <div className="company-lab__notice">
          <Info size={16} aria-hidden="true" />
          <div><strong>Las evaluaciones nuevas las prepara el equipo de Clarity</strong><p>Pídelas por Soporte e indica el cargo y las personas.</p></div>
          <Button variant="outline" size="sm" onClick={() => setRequesting(true)}>Pedir evaluación</Button>
        </div>
        <label className="company-lab__search"><Search size={16} aria-hidden="true" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por persona o cargo" aria-label="Buscar ficha" /></label>
        {filtered.length
          ? <div className="company-lab__grid">{filtered.map(ficha => <FichaCard key={ficha.id} ficha={ficha} onOpen={openFicha} />)}</div>
          : <div className="company-lab__empty"><EmptyState icon={<Search size={24} />} title="No encontramos fichas" description="Prueba con otra búsqueda." /></div>}
      </>}
    {selected && <FichaDrawer key={selected.id} ficha={selected} onClose={() => setSelected(null)} onDownloadReport={downloadReport} downloadError={downloadError} />}
    {requesting && <TicketFormModal isOpen onClose={() => setRequesting(false)} initialData={{ title: 'Pedir evaluación', description: 'Necesitamos una evaluación de diagnóstico. Cargo y personas: ' }} />}
  </div>;
}
