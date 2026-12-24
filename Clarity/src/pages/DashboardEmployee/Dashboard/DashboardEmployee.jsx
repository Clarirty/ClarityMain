import React, { useState, useEffect } from 'react';
import { getEmployeeDashboardData } from './services/employeeDashboardService';
import { useAuth } from '../../../auth/useAuth';

import EmployeeHeader from './components/EmployeeHeader/EmployeeHeader';
import EmployeeStatsRow from './components/EmployeeStatsRow/EmployeeStatsRow';
import SkillsRadarChart from './components/SkillsRadarChart/SkillsRadarChart';
import ExamResults from './components/ExamResults/ExamResults';
import ActiveCoursesTable from './components/ActiveCoursesTable/ActiveCoursesTable';
import UpcomingTasks from './components/UpcomingTasks/UpcomingTasks';
import DailyChallengeNotice from '@/features/challenges/components/DailyChallengeNotice/DailyChallengeNotice';
import { EmptyState } from '@/components/ui';
import { LoadingState } from '@/components/feedback';
import { AlertCircle } from 'lucide-react';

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
    return () => {
      cancelled = true;
    };
  }, []);

  let content;
  if (isLoading) content = <LoadingState label="Cargando tu progreso…" />;
  else if (error || !data) content = <EmptyState variant="soft" icon={<AlertCircle size={28} />} title="No pudimos cargar tu progreso" description={error?.message || 'Intenta actualizar la página.'} />;
  else content = (
    <>
      <EmployeeStatsRow stats={data.stats} />
      <div className="dashboard-split">
        <SkillsRadarChart data={data.skills} />
        <div className="dashboard-split__side">
          <ExamResults diagnosticExams={data.diagnosticExams} />
          <UpcomingTasks tasks={data.upcomingTasks} />
        </div>
      </div>
      <ActiveCoursesTable courses={data.activeCourses} />
    </>
  );

  return (
    <div className="dashboard-employee-container">
      <EmployeeHeader employee={employee} />
      <DailyChallengeNotice />
      {content}
    </div>
  );
};

export default DashboardEmployee;
