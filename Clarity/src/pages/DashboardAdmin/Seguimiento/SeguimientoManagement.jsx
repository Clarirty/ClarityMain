import React, { useEffect, useMemo, useState } from 'react';
import { SectionHeader } from '@/components/layout';
import { Card, EmptyState, StatCard } from '@/components/ui';
import { LoadingState } from '@/components/feedback';
import { AlertCircle, CheckCircle2, ClipboardList, Clock3, Target } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import './SeguimientoManagement.css';

export default function SeguimientoManagement() {
  const [members, setMembers] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    apiRequest('/company-profile/team', { signal: controller.signal })
      .then(data => { if (!cancelled) setMembers(data.members || []); })
      .catch(cause => { if (!cancelled && cause.name !== 'AbortError') setError(cause); });
    return () => { cancelled = true; controller.abort(); };
  }, []);
  const workers = useMemo(() => (members || []).filter(member => member.role === 'Usuario'), [members]);
  if (error) return <EmptyState icon={<AlertCircle size={28} />} title="No pudimos cargar el seguimiento" description={error.message} />;
  if (!members) return <LoadingState label="Analizando el aprendizaje del equipo…" />;
  const overdue = workers.reduce((total, member) => total + member.courses.overdue, 0);
  const diagnostics = workers.filter(member => member.diagnostic.pending).length;
  const completed = workers.reduce((total, member) => total + member.courses.completed, 0);
  const attention = workers.filter(member => member.needsAttention);
  return <div className="learning-followup">
    <SectionHeader badge="Tu organización" title="Seguimiento" subtitle="Prioriza a las personas que requieren acompañamiento y revisa la evolución real del aprendizaje." />
    <div className="learning-followup__stats"><StatCard icon={<AlertCircle size={20} />} label="Cursos obligatorios vencidos" value={overdue} variant={overdue ? 'danger' : 'success'} /><StatCard icon={<ClipboardList size={20} />} label="Diagnósticos pendientes" value={diagnostics} variant="warning" /><StatCard icon={<CheckCircle2 size={20} />} label="Cursos completados" value={completed} variant="success" /></div>
    <Card className="learning-followup__card"><div className="learning-followup__intro"><div><h2>Prioridades de seguimiento</h2><p>Se muestran cursos obligatorios vencidos, diagnósticos que aún esperan respuesta y competencias por debajo del 70 % en su último examen.</p></div><span>{attention.length} personas</span></div>{!attention.length ? <EmptyState variant="soft" tone="teal" icon={<CheckCircle2 size={30} />} title="Todo al día" description="No hay trabajadores con cursos obligatorios vencidos, diagnósticos pendientes ni competencias por reforzar." /> : <div className="learning-followup__list">{attention.map(member => <article className="followup-person" key={member.id}><span className="followup-person__avatar">{member.name.slice(0, 2).toUpperCase()}</span><div className="followup-person__identity"><strong>{member.name}</strong><span>{member.cargo}</span></div><div className="followup-person__reason">{member.courses.overdue > 0 && <span><Clock3 size={15} /> {member.courses.overdue} curso(s) obligatorio(s) vencido(s)</span>}{member.diagnostic.pending && <span><ClipboardList size={15} /> Diagnóstico pendiente</span>}{member.gaps?.length > 0 && <span><Target size={15} /> {member.gaps.length === 1 ? 'Competencia por reforzar' : 'Competencias por reforzar'}: {member.gaps.map(gap => `${gap.name} (${gap.score} %)`).join(', ')}</span>}</div><div className="followup-person__progress"><span>Avance en cursos</span><strong>{member.courses.completed}/{member.courses.total}</strong></div></article>)}</div>}</Card>
  </div>;
}
