import { AlertTriangle, CheckCircle2, CircleDashed, TrendingUp } from 'lucide-react';

/** Estado de la persona como badge, igual que en la captura. */
export const statusOf = member => {
  if (member.courses.overdue > 0) return { label: 'Requiere atención', variant: 'danger', icon: AlertTriangle };
  if (member.diagnostic.pending || member.diagnostic.score === null) return { label: 'Sin diagnóstico', variant: 'neutral', icon: CircleDashed };
  if (member.gaps?.length) return { label: 'Por mejorar', variant: 'warning', icon: TrendingUp };
  return { label: 'En meta', variant: 'success', icon: CheckCircle2 };
};

export const reasonFor = member => {
  if (member.courses.overdue > 0) return `${member.courses.overdue} curso(s) vencido(s)`;
  if (member.diagnostic.pending) return 'Diagnóstico pendiente';
  if (member.gaps?.length) return `${member.gaps.length} competencia(s) por reforzar`;
  return 'Al día';
};

export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
