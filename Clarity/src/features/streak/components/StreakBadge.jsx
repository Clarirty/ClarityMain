import React, { useEffect, useId, useRef, useState } from "react";
import "@/features/challenges/motion/motion.css";
import { useStreak } from "../streakContext";
import { streakMessage } from "../streakText";
import FlameIcon from "./FlameIcon";
import StreakPanel from "./StreakPanel";
import "./Streak.css";

/**
 * La llamita del menú superior: los días de racha siempre a la vista. Encendida si hoy ya practicó; gris si
 * todavía no. Al hacer clic, muestra la semana.
 */
const StreakBadge = () => {
  const streak = useStreak();
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const previous = useRef(null);
  const wrapper = useRef(null);
  const button = useRef(null);
  const panelId = useId();

  // Cuando sube la racha, el número da un salto.
  useEffect(() => {
    if (!streak) return;
    if (previous.current !== null && streak.current > previous.current) setBump((value) => value + 1);
    previous.current = streak.current;
  }, [streak]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!wrapper.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!streak) return null;
  const lit = streak.practiced_today;

  return (
    <div className="streak-badge" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className={`streak-badge__button${lit ? " streak-badge__button--lit" : ""}${streak.at_risk ? " streak-badge__button--risk" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Racha: ${streak.current} ${streak.current === 1 ? "día" : "días"}. ${streakMessage(streak)}`}
        title={streakMessage(streak)}
        onClick={() => setOpen((value) => !value)}
      >
        <FlameIcon size={20} lit={lit} gold={streak.gold_today} animated />
        <span key={bump} className={`streak-badge__count${bump ? " motion-pop" : ""}`}>{streak.current}</span>
      </button>
      {open && (
        <div id={panelId} className="streak-badge__popover motion-rise" role="dialog" aria-labelledby={`${panelId}-title`}>
          <StreakPanel streak={streak} headingId={`${panelId}-title`} />
        </div>
      )}
    </div>
  );
};

export default StreakBadge;
