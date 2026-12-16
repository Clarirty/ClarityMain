import React, { useEffect, useState } from "react";
import { useReducedMotion } from "./useReveal";
import "./motion.css";

/** Un número que sube desde 0 hasta `value` (puntajes). Sin animaciones, muestra el valor de una vez. */
export const CountUp = ({ value, duration = 700 }) => {
  const reduced = useReducedMotion();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (reduced || typeof window.requestAnimationFrame !== "function") return undefined;
    let frame;
    const start = performance.now();
    const tick = (time) => {
      const progress = Math.min(1, (time - start) / duration);
      setCurrent(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  const animated = !reduced && typeof window !== "undefined" && typeof window.requestAnimationFrame === "function";
  return <span>{animated ? current : value}</span>;
};

/** Una barra que crece desde 0 hasta `percent` al aparecer. */
export const GrowBar = ({ percent, delay = 0, className = "" }) => {
  const reduced = useReducedMotion();
  const [grown, setGrown] = useState(null);

  useEffect(() => {
    if (reduced) return undefined;
    const timer = setTimeout(() => setGrown(percent), 60 + delay);
    return () => clearTimeout(timer);
  }, [percent, delay, reduced]);

  const width = reduced ? percent : grown ?? 0;
  return <div className={`grow-bar ${className}`} style={{ width: `${width}%` }} />;
};
