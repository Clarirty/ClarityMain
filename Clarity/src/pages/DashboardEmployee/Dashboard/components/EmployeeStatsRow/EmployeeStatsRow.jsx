import React from 'react';
import { StatCard } from '@/components/ui';

/** Cifras del empleado. Sin íconos: la etiqueta basta y la cifra manda. */
const EmployeeStatsRow = ({ stats }) => (
  <div className="stats-row">
    <StatCard label="Progreso general" value={`${stats.generalProgress}%`} />
    <StatCard label="Cursos obligatorios" value={stats.assignedCourses} />
    <StatCard label="Último diagnóstico" value={stats.currentDiagnostic === null ? '—' : `${stats.currentDiagnostic}%`} />
    <StatCard label="Próximos vencimientos" value={stats.pendingCourses} />
  </div>
);

export default EmployeeStatsRow;
