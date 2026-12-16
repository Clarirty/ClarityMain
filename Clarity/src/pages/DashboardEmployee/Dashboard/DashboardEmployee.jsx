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
 * DashboardEmployee — Vista principal del Dashboard para Empleados.
 * Muestra el progreso general, cursos activos, próximas tareas y gráficos de habilidades.
 */
const DashboardEmployee = () => {
  // El empleado sale de la sesión, no de localStorage. Los listeners de
  // `storage`/`focus` que había acá servían para releerlo cuando cambiaba en
  // otra pestaña; con la cookie de sesión eso ya no aplica.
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

  if (isLoading) return <LoadingState label="Cargando tu progreso…" />;
  if (error || !data) return <EmptyState variant="soft" icon={<AlertCircle size={28} />} title="No pudimos cargar tu progreso" description={error?.message || 'Intenta actualizar la página.'} />;

  return (
    <div className="dashboard-employee-container">
      <EmployeeHeader employee={employee} />

      <DailyChallengeNotice />
      
      <EmployeeStatsRow stats={data.stats} />

      <div className="dashboard-middle-section">
        <SkillsRadarChart data={data.skills} />
        <ExamResults diagnosticExams={data.diagnosticExams} />
      </div>

      <div className="dashboard-bottom-section">
        <ActiveCoursesTable courses={data.activeCourses} />
        <UpcomingTasks tasks={data.upcomingTasks} />
      </div>
    </div>
  );
};

export default DashboardEmployee;
