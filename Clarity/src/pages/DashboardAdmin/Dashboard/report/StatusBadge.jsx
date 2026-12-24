import React from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui';

const STATUS_BADGE = {
  goal: { variant: 'success', icon: CheckCircle2 },
  improve: { variant: 'warning', icon: TrendingUp },
  attention: { variant: 'danger', icon: AlertTriangle },
  none: { variant: 'neutral', icon: CircleDashed },
};

/** Estado de una persona: la misma pareja de color e icono en todo el Resumen. */
export default function StatusBadge({ status, label }) {
  const { variant, icon: Icon } = STATUS_BADGE[status];
  return <Badge variant={variant}><Icon size={12} aria-hidden="true" /> {label}</Badge>;
}
