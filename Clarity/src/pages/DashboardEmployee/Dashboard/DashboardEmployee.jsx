import React, { useState, useEffect, useCallback } from 'react';
import { getEmployeeDashboardData } from './services/employeeDashboardService';
import { getLearningCatalog } from '../Cursos/services/coursesService';
import { useAuth } from '../../../auth/useAuth';

import EmployeeHeader from './components/EmployeeHeader/EmployeeHeader';
import EmployeeStatsRow from './components/EmployeeStatsRow/EmployeeStatsRow';
import SkillsRadarChart from './components/SkillsRadarChart/SkillsRadarChart';
import ExamResults from './components/ExamResults/ExamResults';
import ActiveCoursesTable from './components/ActiveCoursesTable/ActiveCoursesTable';
import UpcomingTasks from './components/UpcomingTasks/UpcomingTasks';
import DailyChallengeNotice from '@/features/challenges/components/DailyChallengeNotice/DailyChallengeNotice';
import { EmptyState } from '@/components/ui';
import { LoadError, Skeleton } from '@/components/feedback';
import { LayoutDashboard } from 'lucide-react';

import './DashboardEmployee.css';

/**
 * DashboardEmployee — inicio del panel del empleado: saludo, desafío del día, cifras,
 * competencias, evolución, próximas tareas y cursos. El saludo se mantiene aunque
 * los datos estén cargando o fallen.
 */
const DashboardEmployee = () => {
  const { user: employee } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getEmployeeDashboardData()
      .then((dashboardData) => {
        if (cancelled) return;
        setData(dashboardData);
        setError(null);
        setIsLoading(false);
      })
      .catch((error) => {
        console.error("Error fetching employee dashboard data:", error);
        if (!cancelled) { setError(error); setIsLoading(false); }
      });
    // El avance de cada curso vive en el catálogo de aprendizaje; si no llega, la tabla sigue sin él.
    Promise.resolve(getLearningCatalog())
      .then((catalog) => {
        if (cancelled || !catalog?.courses) return;
        setProgress(Object.fromEntries(catalog.courses
          .filter(course => course.opportunity?.enrollment_id)
          .map(course => [course.opportunity.enrollment_id, course.opportunity.progress_percent])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => { setIsLoading(true); setError(null); setAttempt(value => value + 1); }, []);

  const isEmpty = data && !data.activeCourses.length && !data.upcomingTasks.length && !data.diagnosticExams.pending && !(data.diagnosticExams.history || []).length;

  let content;
  if (isLoading) content = (
    <div className="dashboard-skeleton" role="status" aria-label="Cargando tu progreso…">
      <Skeleton height={76} /><Skeleton height={110} /><Skeleton height={320} /><Skeleton height={180} />
    </div>
  );
  else if (error || !data) content = <div className="load-error-card"><LoadError title="No pudimos cargar tu panel" description={`${error?.message || 'No se pudo conectar con el servidor.'} Lo que ya guardaste está a salvo; intenta de nuevo.`} onRetry={retry} /></div>;
  else if (isEmpty) content = <div className="panel-card"><EmptyState icon={<LayoutDashboard size={24} />} title="Tu panel se llenará pronto" description="Empieza con tu diagnóstico y tu primer desafío." /></div>;
  else content = (
    <>
      <EmployeeStatsRow stats={data.stats} courses={data.activeCourses} diagnosticExams={data.diagnosticExams} />
      <div className="dashboard-split">
        <SkillsRadarChart data={data.skills} threshold={data.diagnosticExams.threshold} />
        <div className="dashboard-split__side">
          <ExamResults diagnosticExams={data.diagnosticExams} skills={data.skills} />
          <UpcomingTasks tasks={data.upcomingTasks} />
        </div>
      </div>
      <ActiveCoursesTable courses={data.activeCourses} progress={progress} />
    </>
  );

  return (
    <div className="dashboard-employee-container">
      <EmployeeHeader employee={employee} />
      {!isLoading && !error && !isEmpty && <DailyChallengeNotice />}
      {content}
    </div>
  );
};

export default DashboardEmployee;
