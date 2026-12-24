import React, { useCallback, useEffect, useState } from 'react';
import { LoadError, RowsSkeleton } from '@/components/feedback';
import { apiRequest } from '@/lib/apiRequest';
import CourseQuotaPanel from '@/features/courses/components/CourseQuotaPanel';
import CourseDuePolicyPanel from '@/features/courses/components/CourseDuePolicyPanel';

export default function CompanyLearningSettings() {
  const [company, setCompany] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/company-profile', { signal: controller.signal })
      .then(data => { setCompany(data); setError(null); })
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause); });
    return () => controller.abort();
  }, [attempt]);
  const reload = useCallback(async () => setCompany(await apiRequest('/company-profile')), []);

  let content;
  if (error) content = <LoadError title="No pudimos cargar la configuración" description={error.message} onRetry={() => { setError(null); setAttempt(value => value + 1); }} />;
  else if (!company) content = <RowsSkeleton label="Cargando la configuración de aprendizaje…" rows={2} />;
  else {
    const context = {
      role: 'Admin',
      can_create: company.owned_courses < company.course_creation_limit,
      quota: { used: company.owned_courses, limit: company.course_creation_limit },
    };
    content = <>
      <CourseQuotaPanel context={context} />
      <CourseDuePolicyPanel key={String(company.diagnostic_exam_due_days)} policy={{ exam_days: company.diagnostic_exam_due_days }} onChanged={reload} />
    </>;
  }

  return <section className="company-section" aria-labelledby="company-learning-settings-title">
    <header className="company-section__head"><h2 id="company-learning-settings-title">Configuración de aprendizaje</h2></header>
    <div className="company-box">{content}</div>
  </section>;
}
