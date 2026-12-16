import React, { useId } from "react";

const COLORS = {
  off: { outer: ["var(--streak-off)", "var(--streak-off)"], inner: ["var(--ink-200)", "var(--ink-200)"] },
  lit: { outer: ["var(--flame-400)", "var(--flame-600)"], inner: ["var(--flame-300)", "var(--flame-400)"] },
  gold: { outer: ["var(--gold-400)", "var(--gold-600)"], inner: ["var(--gold-50)", "var(--gold-200)"] },
};

/**
 * La llamita de la racha. Encendida: naranja con el centro amarillo y un parpadeo suave. Dorada (el día que hizo
 * todos sus desafíos): oro con el centro casi blanco y un brillo. Apagada: gris.
 *
 * @param {number}  size
 * @param {boolean} lit
 * @param {boolean} gold     - Día dorado (solo si está encendida)
 * @param {boolean} animated - Parpadeo (solo si está encendida y la persona no pidió reducir movimiento)
 */
const FlameIcon = ({ size = 24, lit = true, gold = false, animated = false, className = "" }) => {
  const id = useId().replace(/:/g, "");
  const outer = `flame-outer-${id}`;
  const inner = `flame-inner-${id}`;
  const tone = COLORS[!lit ? "off" : gold ? "gold" : "lit"];
  return (
    <svg
      width={size}
      height={Math.round(size * 1.2)}
      viewBox="0 0 40 48"
      aria-hidden="true"
      focusable="false"
      className={`flame-icon${lit ? " flame-icon--lit" : ""}${lit && gold ? " flame-icon--gold" : ""}${lit && animated ? " flame-icon--alive" : ""} ${className}`}
    >
      <defs>
        <linearGradient id={outer} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: tone.outer[0] }} />
          <stop offset="1" style={{ stopColor: tone.outer[1] }} />
        </linearGradient>
        <linearGradient id={inner} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: tone.inner[0] }} />
          <stop offset="1" style={{ stopColor: tone.inner[1] }} />
        </linearGradient>
      </defs>
      <path
        className="flame-icon__outer"
        fill={`url(#${outer})`}
        d="M21.5 2.5c.9 6.4-2.4 10.2-5.6 13.9C12.6 20.2 8 24.3 8 31.4 8 39.5 13.7 45.5 20 45.5S32 39.5 32 31.4c0-5.1-2.2-8.9-4.6-11.6-.4 3-1.7 5.2-3.9 6.3 1.9-8.6.4-17.2-2-23.6Z"
      />
      <path
        className="flame-icon__inner"
        fill={`url(#${inner})`}
        d="M20.4 24.5c-.2 3.3-2.1 5.1-3.8 6.9-1.6 1.7-3 3.4-3 6.3 0 4 2.9 7.3 6.4 7.3s6.4-3.3 6.4-7.3c0-2.6-1.1-4.6-2.5-6.1-.3 1.4-1 2.4-2.1 2.9.6-3.7.2-7-1.4-10Z"
      />
    </svg>
  );
};

export default FlameIcon;
