import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import './TrendDelta.css';

const TREND = {
  up: { Icon: TrendingUp, className: 'trend-delta--up', sign: '+' },
  down: { Icon: TrendingDown, className: 'trend-delta--down', sign: '−' },
  same: { Icon: Minus, className: 'trend-delta--same', sign: '' },
};

/**
 * TrendDelta — cambio en puntos entre dos mediciones. Verde si mejoró, rojo si
 * bajó y gris si quedó igual, para que un retroceso nunca se vea como un logro.
 * Sin cambio calculable (no hay medición anterior) no muestra nada.
 *
 * @param {number|null} change - puntos de diferencia (positivo mejoró, negativo bajó)
 * @param {string} label       - a qué se compara ("vs. examen anterior")
 */
const TrendDelta = ({ change, label, className = '' }) => {
  if (change === null || change === undefined) return null;
  const trend = change > 0 ? 'up' : change < 0 ? 'down' : 'same';
  const { Icon, className: tone, sign } = TREND[trend];
  const text = trend === 'same' ? 'Sin cambios' : `${sign}${Math.abs(change)} pts`;
  return (
    <span className={`trend-delta ${tone} ${className}`.trim()} title={label}>
      <Icon size={14} aria-hidden="true" />
      <span>{text}</span>
      {label && <span className="trend-delta__label">{label}</span>}
    </span>
  );
};

export default TrendDelta;
