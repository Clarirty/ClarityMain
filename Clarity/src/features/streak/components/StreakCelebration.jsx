import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useInRouterContext, useLocation, useNavigate } from "react-router-dom";
import { Flame, X } from "lucide-react";
import { Button } from "@/components/ui";
import { useDialog } from "@/hooks/useDialog";
import { streakDays } from "../streakText";
import StreakWeek from "./StreakWeek";
import "./Streak.css";

/** Los botones que llevan a otra pantalla (solo dentro del enrutador). */
const RouteActions = ({ action, onClose }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inChallenges = pathname.includes("/desafios");
  return (
    <>
      <Button ref={action} onClick={() => { onClose(); if (inChallenges) navigate("/employee/desafios"); }}>{inChallenges ? "Volver a desafíos" : "Continuar"}</Button>
      <Button variant="ghost" onClick={() => { onClose(); navigate("/employee/dashboard"); }}>Ir al inicio</Button>
    </>
  );
};

/**
 * La celebración al encender la racha del día, a pantalla completa: los días, la semana y a dónde seguir. Se cierra
 * con sus botones, con la X o con Escape.
 */
const StreakCelebration = ({ streak, onClose }) => {
  const routed = useInRouterContext();
  const action = useRef(null);
  const dialog = useDialog(true, onClose);

  useEffect(() => { action.current?.focus(); }, []);

  return createPortal(
    <div ref={dialog} className="streak-celebration" data-ui="app" role="dialog" aria-modal="true" aria-labelledby="streak-celebration-title" aria-describedby="streak-celebration-text" tabIndex={-1}>
      <header className="streak-celebration__bar">
        <button type="button" className="streak-celebration__close" onClick={onClose} aria-label="Cerrar"><X size={18} aria-hidden="true" /></button>
        <span className="streak-celebration__track" aria-hidden="true" />
        <span className="streak-celebration__step">Listo</span>
      </header>
      <div className="streak-celebration__body">
        <span className="streak-celebration__flame" aria-hidden="true"><Flame size={30} fill="currentColor" /></span>
        <h2 id="streak-celebration-title" className="streak-celebration__title">{streakDays(streak.current)} de racha</h2>
        <p id="streak-celebration-text" className="streak-celebration__text">
          Practicaste hoy. Vuelve mañana para llegar a {streakDays(streak.current + 1)}.
        </p>
        <StreakWeek week={streak.week} celebrate />
        <div className="streak-celebration__actions">
          {routed ? <RouteActions action={action} onClose={onClose} /> : <Button ref={action} onClick={onClose}>Continuar</Button>}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default StreakCelebration;
