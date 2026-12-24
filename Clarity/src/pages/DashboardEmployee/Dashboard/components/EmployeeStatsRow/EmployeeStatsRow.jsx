import React, { useState } from 'react';
import { StatCard } from '@/components/ui';
import TrendDelta from '../../../components/TrendDelta/TrendDelta';
import { useStreak } from '@/features/streak/streakContext';

const DAY = 86400000;

/** "1 vence en 5 días": cuántos cursos sin terminar vencen pronto y cuándo vence el primero. */
function dueSummary(courses, now) {
  const open = courses.filter(course => course.status !== 'Completed' && course.dueAt);
  const late = open.filter(course => Date.parse(course.dueAt) < now).length;
  if (late) return `${late} ${late === 1 ? 'vencido' : 'vencidos'}`;
  const soon = open.map(course => Math.ceil((Date.parse(course.dueAt) - now) / DAY)).filter(days => days <= 30).sort((a, b) => a - b);
  if (!soon.length) return 'Sin vencimientos cercanos';
  const first = soon[0];
  const count = soon.filter(days => days === first).length;
  return `${count} ${count === 1 ? 'vence' : 'vencen'} ${first <= 0 ? 'hoy' : `en ${first} ${first === 1 ? 'día' : 'días'}`}`;
}

/** Cifras del empleado. Sin íconos: la etiqueta basta y la cifra manda. */
const EmployeeStatsRow = ({ stats, courses, diagnosticExams }) => {
  const streak = useStreak();
  const [now] = useState(() => Date.now());
  const completed = courses.filter(course => course.status === 'Completed').length;
  const current = stats.currentDiagnostic;
  const change = diagnosticExams?.changeSincePrevious;

  return (
    <div className="stats-row">
      <StatCard label="Cursos en curso" value={stats.activeCourses} trend={{ type: 'note', value: dueSummary(courses, now) }} />
      <StatCard label="Completados" value={completed} trend={{ type: 'note', value: `de ${courses.length} ${courses.length === 1 ? 'curso' : 'cursos'}` }} />
      <StatCard label="Último diagnóstico" value={current === null || current === undefined ? '—' : `${current} %`} trend={change === null || change === undefined ? { type: 'note', value: current === null || current === undefined ? 'Aún no lo presentas' : 'Tu punto de partida' } : { type: 'delta', value: <TrendDelta change={change} label="desde el anterior" /> }} />
      <StatCard label="Racha" value={streak ? streak.current : '—'} trend={streak ? { type: 'note', value: streak.practiced_today ? 'Hoy ya practicaste' : streak.at_risk ? 'En riesgo: hoy sin practicar' : 'Practica hoy para empezarla' } : undefined} />
    </div>
  );
};

export default EmployeeStatsRow;
