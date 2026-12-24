import { AlertTriangle, CheckCircle2, CircleDashed, TrendingUp } from 'lucide-react';
import { personStatus } from '../Dashboard/report/metrics';

const BADGES = {
  attention: { variant: 'danger', icon: AlertTriangle },
  none: { variant: 'neutral', icon: CircleDashed },
  improve: { variant: 'warning', icon: TrendingUp },
  goal: { variant: 'success', icon: CheckCircle2 },
};

/** Estado de la persona como badge, con la misma regla que el Resumen. */
export const statusOf = member => {
  const { key, label } = personStatus({
    overall: member.diagnostic.pending ? null : member.diagnostic.score,
    courses: member.courses,
    gapsCount: member.gaps?.length || 0,
  });
  return { key, label, ...BADGES[key] };
};

export const needsAttention = member => statusOf(member).key === 'attention';

export const reasonFor = member => {
  if (member.courses.overdue > 0) return `${member.courses.overdue} curso(s) vencido(s)`;
  if (member.diagnostic.pending) return 'Diagnóstico pendiente';
  if (member.gaps?.length) return `${member.gaps.length} competencia(s) por reforzar`;
  return 'Al día';
};

export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
