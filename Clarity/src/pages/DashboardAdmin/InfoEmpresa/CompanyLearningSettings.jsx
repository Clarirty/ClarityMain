import React, { useEffect, useState } from 'react';
import { Alert, LoadingState } from '@/components/feedback';
import { apiRequest } from '@/lib/apiRequest';
import CourseQuotaPanel from '@/features/courses/components/CourseQuotaPanel';
import CourseDuePolicyPanel from '@/features/courses/components/CourseDuePolicyPanel';
import './CompanyLearningSettings.css';

export default function CompanyLearningSettings() {
  const [company, setCompany] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile', { signal: controller.signal })
      .then(setCompany)
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, []);
  const reload = async () => setCompany(await apiRequest('/company-profile'));
  if (error) return <Alert variant="danger">No pudimos cargar la configuración de aprendizaje: {error.message}</Alert>;
  if (!company) return <LoadingState label="Cargando la configuración de aprendizaje…" inline />;
  const context = {
    role: 'Admin',
    can_create: company.owned_courses < company.course_creation_limit,
    quota: { used: company.owned_courses, limit: company.course_creation_limit },
  };
  return <section className="company-learning-settings" aria-labelledby="company-learning-settings-title">
    <header><h2 id="company-learning-settings-title">Configuración de aprendizaje</h2><p>Consulta tu convenio y configura los plazos operativos desde un único lugar.</p></header>
    <div className="company-learning-settings__panels">
      <CourseQuotaPanel context={context} onChanged={reload} />
      <CourseDuePolicyPanel key={String(company.diagnostic_exam_due_days)} policy={{ exam_days: company.diagnostic_exam_due_days }} onChanged={reload} />
    </div>
  </section>;
}
