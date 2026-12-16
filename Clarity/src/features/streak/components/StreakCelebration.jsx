import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";
import { useReducedMotion } from "@/features/challenges/motion/useReveal";
import "@/features/challenges/motion/motion.css";
import { streakDays } from "../streakText";
import FlameIcon from "./FlameIcon";
import StreakWeek from "./StreakWeek";
import "./Streak.css";

/**
 * La celebración al encender la racha del día: la llamita grande, el número que sube y la semana con el día de
 * hoy encendiéndose. Se cierra con el botón, con Escape o tocando fuera.
 */
const StreakCelebration = ({ from, streak, onClose }) => {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(reduced ? streak.current : from);
  const action = useRef(null);
  const opener = useRef(typeof document !== "undefined" ? document.activeElement : null);

  useEffect(() => {
    if (reduced || count === streak.current) return undefined;
    const timer = setTimeout(() => setCount(streak.current), 650);
    return () => clearTimeout(timer);
  }, [reduced, count, streak]);

  useEffect(() => {
    action.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const previous = opener.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [onClose]);

  const title = streak.current === 1 ? "¡Encendiste tu racha!" : `¡${streakDays(streak.current)} de racha!`;

  return createPortal(
    <div className="streak-celebration" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="streak-celebration__card" role="dialog" aria-modal="true" aria-labelledby="streak-celebration-title" aria-describedby="streak-celebration-text">
        <div className="streak-celebration__flame">
          <span className="streak-celebration__glow" aria-hidden="true" />
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index} className="streak-celebration__spark" style={{ "--a": `${index * 45}deg` }} aria-hidden="true" />
          ))}
          <FlameIcon size={92} lit animated />
        </div>
        <p className="streak-celebration__count" aria-hidden="true">
          <span key={count} className="motion-pop">{count}</span>
        </p>
        <h2 id="streak-celebration-title" className="streak-celebration__title">{title}</h2>
        <p id="streak-celebration-text" className="streak-celebration__text">
          Practicaste hoy. Vuelve mañana para llegar a {streakDays(streak.current + 1)}.
        </p>
        <StreakWeek week={streak.week} celebrate />
        <Button ref={action} variant="primary" fullWidth onClick={onClose}>¡Seguir!</Button>
      </div>
    </div>,
    document.body,
  );
};

export default StreakCelebration;
