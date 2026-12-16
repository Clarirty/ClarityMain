import React from 'react';
import { Target, BookOpen, TrendingUp, Clock } from 'lucide-react';
import { StatCard } from '@/components/ui';

/**
 * EmployeeStatsRow — Grilla de estadísticas principales del empleado.
 * Muestra progreso general, cursos asignados, diagnóstico y cursos pendientes.
 *
 * @param {Object} stats - Métricas principales a renderizar
 */
const EmployeeStatsRow = ({ stats }) => {
  return (
    <div className="stats-row">
      <StatCard 
        label="Progreso General"
        value={`${stats.generalProgress}%`}
        icon={<Target size={24} />}
        variant="primary"
      />

      <StatCard 
        label="Cursos obligatorios"
        value={stats.assignedCourses}
        icon={<BookOpen size={24} />}
        variant="success"
      />

      <StatCard 
        label="Último diagnóstico"
        value={stats.currentDiagnostic === null ? '—' : `${stats.currentDiagnostic}%`}
        icon={<TrendingUp size={24} />}
        variant="info"
      />

      <StatCard 
        label="Próximos vencimientos"
        value={stats.pendingCourses}
        icon={<Clock size={24} />}
        variant="warning"
      />
    </div>
  );
};

export default EmployeeStatsRow;
