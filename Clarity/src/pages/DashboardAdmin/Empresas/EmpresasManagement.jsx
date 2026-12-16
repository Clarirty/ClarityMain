import React, { useEffect, useState } from 'react';
import { SectionHeader } from '@/components/layout';
import { Card, EmptyState, Badge } from '@/components/ui';
import { Building2, BriefcaseBusiness, CircleUserRound, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/apiRequest';
import CourseQuotaPanel from '@/features/courses/components/CourseQuotaPanel';
import CourseDuePolicyPanel from '@/features/courses/components/CourseDuePolicyPanel';
import './EmpresasManagement.css';

const date = value => value ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T00:00:00`)) : 'Sin fecha definida';

export default function EmpresasManagement() {
  const [company, setCompany] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    apiRequest('/company-profile', { signal: controller.signal })
      .then(data => { if (!cancelled) setCompany(data); })
      .catch(cause => { if (!cancelled && cause.name !== 'AbortError') setError(cause); });
    return () => { cancelled = true; controller.abort(); };
  }, []);
  if (error) return <EmptyState className="company-profile__empty" icon={<Building2 size={28} />} title="No pudimos cargar tu empresa" description={error.message} />;
  if (!company) return <div className="company-profile__loading">Cargando el perfil de tu empresa…</div>;
  const courseContext = { role: 'Admin', can_create: company.owned_courses < company.course_creation_limit, quota: { used: company.owned_courses, limit: company.course_creation_limit } };
  const reloadCompany = async () => { try { setCompany(await apiRequest('/company-profile')); } catch (cause) { setError(cause); } };
  return <div className="company-profile">
    <SectionHeader badge="Tu organización" title={company.name} subtitle="Información institucional, convenio y estructura de tu empresa." />
    <div className="company-profile__metrics">
      <Card><CircleUserRound size={20} /><span>Usuarios activos</span><strong>{company.active_members} {company.user_limit ? `/ ${company.user_limit}` : ''}</strong></Card>
      <Card><BriefcaseBusiness size={20} /><span>Cargos activos</span><strong>{company.active_positions || '—'}</strong></Card>
      <Card><ShieldCheck size={20} /><span>Cursos propios</span><strong>{company.course_creation_limit}</strong></Card>
    </div>
    <div className="company-profile__grid">
      <Card className="company-profile__card"><h2>Convenio con Clarity</h2><dl><div><dt>Plan</dt><dd>{company.plan_name}</dd></div><div><dt>Renovación</dt><dd>{date(company.renewal_date)}</dd></div><div><dt>Cupo de cursos</dt><dd>{company.course_creation_limit} cursos propios</dd></div><div><dt>Usuarios permitidos</dt><dd>{company.user_limit || 'Por definir'}</dd></div></dl></Card>
      <Card className="company-profile__card"><h2>Datos generales</h2><p>{company.description || 'Aún no hay una descripción institucional registrada. El equipo de Clarity puede completarla al configurar el convenio.'}</p>{company.special_permissions?.length > 0 && <div className="company-profile__tags">{company.special_permissions.map(permission => <Badge key={permission} variant="info">{permission}</Badge>)}</div>}</Card>
      <Card className="company-profile__card company-profile__card--wide"><h2>Configuración de aprendizaje</h2><p>Consulta tu convenio y configura los plazos operativos desde un único lugar.</p><div className="company-profile__learning-settings"><CourseQuotaPanel context={courseContext} onChanged={reloadCompany} /><CourseDuePolicyPanel key={String(company.diagnostic_exam_due_days)} policy={{ exam_days: company.diagnostic_exam_due_days }} onChanged={reloadCompany} /></div></Card>
      <Card className="company-profile__card company-profile__card--wide"><h2>Estructura y usuarios</h2><p>Los cargos, el organigrama y la gestión de colaboradores se administran desde el registro corporativo de la empresa. Esta vista muestra el resumen disponible para tu organización.</p><div className="company-profile__notice"><BriefcaseBusiness size={18} /><span>Cuando la matriz de cargos se complete, aparecerá aquí la estructura activa por área y rol.</span></div></Card>
    </div>
  </div>;
}
