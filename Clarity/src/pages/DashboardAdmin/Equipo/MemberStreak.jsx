import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui';
import { apiRequest } from '@/lib/apiRequest';
import FlameIcon from '@/features/streak/components/FlameIcon';
import StreakCalendar from '@/features/streak/components/StreakCalendar';
import { streakDays } from '@/features/streak/streakText';
import './MemberStreak.css';

/** Una línea sobre cómo va la racha de alguien, en tercera persona y sin género. */
const statusOf = streak => {
  if (!streak) return 'Sin datos';
  if (streak.gold_today) return 'Día dorado hoy: hizo todos sus desafíos';
  if (streak.practiced_today) return 'Practicó hoy';
  if (streak.at_risk) return 'Aún no practica hoy';
  return streak.last_day ? 'Racha apagada' : 'Todavía no practica';
};

/** La racha de una persona en su celda del directorio (la columna ya dice «Racha»). `streak` es null mientras carga o si no se pudo cargar. */
export const StreakCell = ({ streak }) => (
  <span className={`team-member__streak${streak?.practiced_today ? ' is-lit' : ''}`} title={statusOf(streak)}>
    <FlameIcon size={14} lit={Boolean(streak?.practiced_today)} gold={Boolean(streak?.gold_today)} />
    <strong>{streak ? streak.current : '—'}</strong>
    <span className="sr-only">{streak ? ` ${streak.current === 1 ? 'día' : 'días'}. ${streak.gold_today ? 'Día dorado hoy' : statusOf(streak)}` : ''}</span>
  </span>
);

/**
 * La racha de una persona en su panel: el número grande, la mejor racha y su calendario mes a mes. El calendario se
 * pide al abrir el panel (no viene en la lista del equipo).
 */
export const MemberStreakCard = ({ memberId }) => {
  const [state, setState] = useState({ id: null, streak: null, error: '' });

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/streak/team/${memberId}`, { signal: controller.signal })
      .then(streak => setState({ id: memberId, streak, error: '' }))
      .catch(cause => { if (cause.name !== 'AbortError') setState({ id: memberId, streak: null, error: cause.message || 'No pudimos cargar la racha.' }); });
    return () => controller.abort();
  }, [memberId]);

  const ready = state.id === memberId;
  const { streak } = state;
  return (
    <Card className="member-streak">
      <h3>Racha de práctica</h3>
      {!ready ? <p className="member-streak__note">Cargando la racha…</p>
        : state.error ? <p className="member-streak__note">{state.error}</p>
          : <>
            <div className={`member-streak__summary${streak.gold_today ? ' is-gold' : ''}`}>
              <FlameIcon size={40} lit={streak.practiced_today} gold={streak.gold_today} animated />
              <div>
                <strong>{streak.current} <span>{streak.current === 1 ? 'día' : 'días'} seguidos</span></strong>
                <small>{statusOf(streak)} · mejor racha: {streakDays(streak.longest)}</small>
              </div>
            </div>
            <StreakCalendar days={streak.days} goldDays={streak.gold_days} today={streak.today} showSummary />
          </>}
    </Card>
  );
};
