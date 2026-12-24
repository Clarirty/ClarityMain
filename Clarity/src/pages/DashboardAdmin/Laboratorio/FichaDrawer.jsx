import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, Download } from 'lucide-react';
import { Button, EmptyState, LevelMeter, SlideOver } from '@/components/ui';
import { Alert, RowsSkeleton } from '@/components/feedback';
import { apiRequest } from '@/lib/apiRequest';
import { VersionResultsPanel } from '@/features/laboratory/components/VersionResultsPanel';
import '@/features/laboratory/components/ExamSidebar.css';
import { shortDate } from './fichaFormat';

const THRESHOLD = 70;
const percent = skill => (skill.total ? Math.round((skill.correct / skill.total) * 100) : 0);

/**
 * Ficha diagnóstica de una persona (solo consulta): contexto, competencias, versiones del examen con sus resultados
 * y la descarga del informe. Se monta solo mientras está abierta; `key` por persona.
 */
export default function FichaDrawer({ ficha, onClose, onDownloadReport, downloadError }) {
  // La lista llega de la más nueva a la más vieja; las pestañas van en orden de creación.
  const versions = [...(ficha.versions || [])].reverse();
  const [versionId, setVersionId] = useState(() => ficha.versions?.[0]?.id ?? null);
  const [context, setContext] = useState({ loading: true, data: null, error: '' });
  const [detail, setDetail] = useState({ id: null, data: null, error: '' });
  const [reviewing, setReviewing] = useState(false);
  const version = versions.find(item => item.id === versionId) || null;
  const answered = Boolean(version?.completedAt);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/company-profile/laboratory/targets/${ficha.user.id}/context`, { signal: controller.signal })
      .then(data => setContext({ loading: false, data, error: '' }))
      .catch(cause => { if (cause.name !== 'AbortError') setContext({ loading: false, data: null, error: cause.message }); });
    return () => controller.abort();
  }, [ficha.user.id]);

  useEffect(() => {
    if (!versionId || !answered) return undefined;
    const controller = new AbortController();
    apiRequest(`/company-profile/laboratory/versions/${versionId}`, { signal: controller.signal })
      .then(data => setDetail({ id: versionId, data, error: '' }))
      .catch(cause => { if (cause.name !== 'AbortError') setDetail({ id: versionId, data: null, error: cause.message }); });
    return () => controller.abort();
  }, [versionId, answered]);

  const ready = detail.id === versionId;
  const bySkill = ready ? detail.data?.result?.bySkill || [] : [];
  const below = bySkill.filter(skill => percent(skill) < THRESHOLD);
  const personal = context.data?.personalContext;
  const goal = personal?.goalSummary || context.data?.companyContext?.answers?.goals?.final;
  const currentCargo = context.data?.worker?.cargo;
  const cargoChanged = Boolean(currentCargo && ficha.jobTitle && currentCargo.trim().toLocaleLowerCase('es') !== ficha.jobTitle.trim().toLocaleLowerCase('es'));
  const choose = id => { setVersionId(id); setReviewing(false); };

  return (
    <SlideOver isOpen onClose={onClose} title="Ficha diagnóstica" size="lg"
      footer={<>
        <Button variant="outline" type="button" onClick={onClose}>Cerrar</Button>
        {answered && <Button type="button" iconLeft={<Download size={16} />} onClick={() => onDownloadReport(version.id)}>Descargar informe PDF</Button>}
      </>}>
      <div className="company-lab__detail">
        <div className="company-lab__who"><strong>{ficha.user.full_name}</strong><span>{ficha.jobTitle}</span></div>
        {downloadError && <Alert variant="danger">{downloadError}</Alert>}
        {cargoChanged && <Alert variant="info">El cargo actual es {currentCargo}. El resultado corresponde a {ficha.jobTitle}.</Alert>}

        {reviewing && ready && detail.data ? <VersionResultsPanel key={detail.data.exam.id} detail={detail.data} onClose={() => setReviewing(false)} /> : <>
          <section>
            <h4>Contexto del objetivo</h4>
            {context.loading ? <RowsSkeleton label="Cargando el contexto…" rows={2} />
              : context.error ? <p>{context.error}</p>
                : <p>{goal || 'La empresa aún no ha completado su cuestionario de contexto.'}</p>}
            {personal?.desiredOutcome && <p>Resultado esperado: {personal.desiredOutcome}</p>}
          </section>

          <section>
            <h4>Competencias evaluadas</h4>
            {ficha.skills?.length
              ? <ul className="company-lab__chips">{ficha.skills.map(skill => <li key={skill.id}>{skill.skill}</li>)}</ul>
              : <p>No hay competencias registradas en esta ficha.</p>}
          </section>

          <section>
            <h4>Versiones del examen</h4>
            <div className="company-lab__versions" role="tablist" aria-label="Versiones del examen">
              {versions.map(item => <button key={item.id} type="button" role="tab" aria-selected={item.id === versionId} onClick={() => choose(item.id)}>v{item.version} · {shortDate(item.completedAt || item.createdAt)}</button>)}
            </div>
          </section>

          {version && !answered && <div className="company-lab__unanswered">
            <EmptyState icon={<Clock3 size={24} />} title="Esta versión no tiene respuestas" description={`Se creó el ${shortDate(version.createdAt)} y sigue pendiente.`} />
          </div>}

          {answered && <section>
            <h4>Resultados de la versión</h4>
            {!ready ? <RowsSkeleton label="Cargando los resultados…" rows={3} />
              : detail.error ? <Alert variant="danger">{detail.error}</Alert>
                : <>
                  {bySkill.length ? <div className="company-lab__results">
                    <table>
                      <thead><tr><th scope="col">Competencia</th><th scope="col">Aciertos</th><th scope="col">Puntaje</th><th scope="col">Meta</th></tr></thead>
                      <tbody>{bySkill.map(skill => <tr key={skill.skill_id}>
                        <th scope="row">{skill.skill_name}</th>
                        <td>{skill.correct} de {skill.total}</td>
                        <td><LevelMeter score={percent(skill)} threshold={THRESHOLD} /></td>
                        <td>{THRESHOLD}%</td>
                      </tr>)}</tbody>
                    </table>
                  </div> : <p>Resultado general: {version.percentage}%.</p>}
                  {below.length > 0 && <p className="company-lab__note">Por reforzar: {below.map(skill => skill.skill_name).join(', ')}.</p>}
                  <Button variant="ghost" size="sm" type="button" onClick={() => setReviewing(true)}>Ver respuestas</Button>
                </>}
          </section>}
        </>}
      </div>
    </SlideOver>
  );
}
