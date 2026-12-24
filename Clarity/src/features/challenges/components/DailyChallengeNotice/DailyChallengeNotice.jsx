import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Flame, X } from "lucide-react";
import { Button } from "@/components/ui";
import { useStreak } from "@/features/streak/streakContext";
import { listChallenges } from "../../services/challengeService";
import "./DailyChallengeNotice.css";

const dismissKey = (day) => `clarity:challenge-notice:${day}`;
const readDismissed = (day) => {
  try { return window.localStorage.getItem(dismissKey(day)) === "1"; } catch { return false; }
};
const saveDismissed = (day) => {
  try { window.localStorage.setItem(dismissKey(day), "1"); } catch { /* sin almacenamiento: se oculta solo en esta visita */ }
};

/**
 * Aviso del dashboard: el desafío del día (o los del modo intensivo). Desaparece cuando ya se hicieron los de hoy o
 * si la persona lo cierra (hasta mañana). Si los desafíos no cargan, no muestra nada: es un aviso, no una sección.
 */
const DailyChallengeNotice = () => {
  const navigate = useNavigate();
  const streak = useStreak();
  const [today, setToday] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listChallenges()
      .then((data) => {
        if (cancelled) return;
        setToday(data.today);
        setDismissed(readDismissed(data.today.day));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!today || dismissed) return null;
  const pending = today.challenges.filter((item) => !item.done_today);
  if (!pending.length) return null;

  const intensive = today.mode === "intensive";
  const next = pending[0];
  const done = today.challenges.length - pending.length;
  const close = () => { saveDismissed(today.day); setDismissed(true); };
  const keep = streak?.current > 0 && !streak.practiced_today
    ? ` Practica para mantener tus ${streak.current} ${streak.current === 1 ? "día" : "días"}.`
    : "";

  return (
    <aside className={`challenge-notice${intensive ? " challenge-notice--intensive" : ""}`} aria-label="Desafío del día">
      <span className="challenge-notice__icon" aria-hidden="true">
        <Flame size={18} />
      </span>
      <div className="challenge-notice__body">
        <strong className="challenge-notice__title">
          {intensive ? `Modo intensivo · ${done} de ${today.challenges.length} hechos hoy` : "Tu desafío de hoy te espera"}
        </strong>
        <span className="challenge-notice__meta">«{next.title}» · {next.minutes} min.{keep}</span>
      </div>
      <div className="challenge-notice__actions">
        <Button onClick={() => navigate(intensive ? "/employee/desafios" : `/employee/desafios/${next.id}`)}>
          {intensive ? "Ver mis desafíos" : next.progress.status === "in_progress" ? "Continuar desafío" : "Empezar desafío"}
        </Button>
        <button type="button" className="challenge-notice__close" onClick={close} aria-label="Ocultar hasta mañana">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
};

export default DailyChallengeNotice;
