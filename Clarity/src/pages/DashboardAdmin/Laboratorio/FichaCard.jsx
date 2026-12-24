import React from 'react';
import { CheckCircle2, CircleDashed, Clock3 } from 'lucide-react';
import { Badge, Button, LevelMeter } from '@/components/ui';
import { fichaState } from './fichaFormat';

const ICONS = { done: CheckCircle2, pending: Clock3, draft: CircleDashed };

export default function FichaCard({ ficha, onOpen }) {
  const state = fichaState(ficha);
  const Icon = ICONS[state.key];
  return (
    <article className="company-lab__ficha">
      <header>
        <Badge variant={state.variant} dot={false}><Icon size={12} aria-hidden="true" /> {state.label}</Badge>
        <span>{state.date}</span>
      </header>
      <h2>{ficha.user?.full_name || 'Usuario asignado'}</h2>
      <p>{ficha.jobTitle}</p>
      {state.key === 'done' && state.score !== null && state.score !== undefined
        ? <p className="company-lab__score"><LevelMeter score={state.score} showValue={false} /><span>{state.score}% de aciertos</span></p>
        : <p>Sin resultado todavía</p>}
      <Button variant="outline" size="sm" onClick={() => onOpen(ficha)} aria-label={`Ver ficha de ${ficha.user?.full_name || 'la persona'}`}>Ver ficha</Button>
    </article>
  );
}
