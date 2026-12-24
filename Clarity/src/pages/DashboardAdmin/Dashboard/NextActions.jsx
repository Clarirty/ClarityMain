import React from 'react';
import { Button } from '@/components/ui';

const LABEL = { assign: 'Asignar curso', who: 'Ver quiénes', team: 'Ver en Equipo' };

/** «Qué hacer ahora»: como mucho tres decisiones, cada una con su botón. */
export default function NextActions({ actions, onAction }) {
  if (!actions.length) return null;
  return <ol className="admin-dashboard__panel admin-dashboard__actions">
    {actions.slice(0, 3).map((item, index) => <li key={item.key}>
      <span className="admin-dashboard__step" aria-hidden="true">{index + 1}</span>
      <div><strong>{item.title}</strong><small>{item.detail}</small></div>
      <Button variant="secondary" size="sm" onClick={() => onAction(item.action)}>{LABEL[item.action]}</Button>
    </li>)}
  </ol>;
}
