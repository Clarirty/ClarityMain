import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SectionHeader } from '@/components/layout';
import { Card, EmptyState, SlideOver } from '@/components/ui';
import { LoadingState } from '@/components/feedback';
import { ClipboardList, Info, Search } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import { apiFetch, ApiError } from '@/lib/apiClient';
import { ExamPreviewCard } from '@/features/laboratory/components/ExamPreviewCard';
import { ExamEditPage } from '@/features/laboratory/components/ExamEditPage';
import { VersionResultsPanel } from '@/features/laboratory/components/VersionResultsPanel';
import { downloadPdf } from '@/features/laboratory/downloadPdf';
import '@/features/laboratory/components/ExamSidebar.css';
import './LaboratorioEmpresa.css';

export default function LaboratorioEmpresa() {
  const [fichas, setFichas] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [targetContext, setTargetContext] = useState(null);
  const [versionDetail, setVersionDetail] = useState(null);
  const [detailError, setDetailError] = useState(null);
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [isLoadingVersion, setIsLoadingVersion] = useState(false);
  const selectedIdRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile/laboratory', { signal: controller.signal })
      .then(data => setFichas(data.fichas || []))
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    apiRequest(`/company-profile/laboratory/targets/${selected.user.id}/context`, { signal: controller.signal })
      .then(setTargetContext)
      .catch(cause => { if (cause.name !== 'AbortError') setDetailError(cause); })
      .finally(() => { if (!controller.signal.aborted) setIsLoadingContext(false); });
    return () => controller.abort();
  }, [selected]);

  const filtered = useMemo(() => (fichas || []).filter(ficha =>
    `${ficha.jobTitle} ${ficha.user?.full_name} ${ficha.user?.email}`.toLocaleLowerCase('es')
      .includes(query.trim().toLocaleLowerCase('es'))
  ), [fichas, query]);

  const openFicha = ficha => {
    selectedIdRef.current = ficha.user.id;
    setSelected(ficha);
    setTargetContext(null);
    setVersionDetail(null);
    setDetailError(null);
    setIsLoadingContext(true);
  };

  const openVersion = async version => {
    const userId = selectedIdRef.current;
    setDetailError(null);
    setIsLoadingVersion(true);
    try {
      const detail = await apiRequest(`/company-profile/laboratory/versions/${version.id}`);
      if (selectedIdRef.current === userId) setVersionDetail(detail);
    } catch (cause) { if (selectedIdRef.current === userId) setDetailError(cause); }
    finally { if (selectedIdRef.current === userId) setIsLoadingVersion(false); }
  };

  const closeFicha = () => {
    selectedIdRef.current = null;
    setSelected(null);
  };

  const downloadReport = async examId => {
    setDetailError(null);
    try {
      const response = await apiFetch(`/company-profile/laboratory/versions/${examId}/report`);
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new ApiError(data?.error || 'No pudimos descargar el informe.', { status: response.status });
      }
      const disposition = response.headers.get('Content-Disposition') || '';
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || `examen-diagnostico-${examId}.pdf`;
      downloadPdf({ filename, blob: await response.blob() });
    } catch (cause) { setDetailError(cause); }
  };

  if (error) return <EmptyState icon={<Info size={30} />} title="No pudimos cargar el laboratorio" description={error.message} />;
  if (!fichas) return <LoadingState label="Cargando las evaluaciones de tu empresa…" />;
  return <div className="company-lab">
    <SectionHeader badge="Gestión de la empresa" title="Laboratorio" subtitle="Consulta las fichas diagnósticas ya creadas para tu equipo. Las nuevas evaluaciones se solicitan al equipo de Clarity." />
    <Card className="company-lab__content">
      <div className="company-lab__toolbar">
        <div><h2>Fichas diagnósticas</h2><p>Resultados y estado por persona de tu organización. Abre una ficha para revisar sus competencias.</p></div>
        <label><Search size={16} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar persona o cargo" /></label>
      </div>
      {!filtered.length
        ? <EmptyState variant="soft" icon={<ClipboardList size={30} />} title={query ? 'No encontramos fichas' : 'Aún no hay fichas diagnósticas'} description={query ? 'Prueba con otra búsqueda.' : 'Cuando se creen diagnósticos para tu empresa, podrás revisarlos aquí.'} />
        : <div className="exams-grid">{filtered.map(ficha => <ExamPreviewCard key={ficha.id} exam={ficha} onOpen={openFicha} />)}</div>}
    </Card>
    <SlideOver isOpen={Boolean(selected)} onClose={closeFicha} title={selected?.user.full_name || 'Ficha diagnóstica'} description={selected?.jobTitle} size="xl">
      {selected && <div className="exam-sidebar">
        {detailError && <p className="company-lab__error" role="alert">{detailError.message}</p>}
        {versionDetail
          ? <VersionResultsPanel key={versionDetail.exam.id} detail={versionDetail} onClose={() => setVersionDetail(null)} />
          : <ExamEditPage ficha={selected} jobTitle={selected.jobTitle} resolvedData={{ skills: selected.skills || [] }} selectedSkillIds={selected.skillIds || []} targetContext={targetContext} isLoadingTargetContext={isLoadingContext} isLoadingDetail={isLoadingVersion} onOpenVersion={openVersion} onDownloadReport={downloadReport} />}
      </div>}
    </SlideOver>
  </div>;
}
