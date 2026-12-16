import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

/**
 * Cambio entre dos mediciones. `good` indica qué sentido es bueno: en puntajes
 * subir es bueno ('up'); en cantidad de personas con brechas bajar es bueno
 * ('down'). Lo bueno va en verde, lo malo en rojo y lo igual en gris.
 */
export default function Delta({ change, unit = 'pts', good = 'up', label }) {
  if (change === null || change === undefined) return null;
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'same';
  const tone = direction === 'same' ? 'same' : direction === good ? 'good' : 'bad';
  const Icon = direction === 'up' ? TrendingUp : direction === 'down' ? TrendingDown : Minus;
  const text = direction === 'same' ? 'Sin cambios' : `${change > 0 ? '+' : '−'}${Math.abs(change)} ${unit}`;
  return (
    <span className={`mr-delta mr-delta--${tone}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{text}</span>
      {label && <span className="mr-delta__label">{label}</span>}
    </span>
  );
}
