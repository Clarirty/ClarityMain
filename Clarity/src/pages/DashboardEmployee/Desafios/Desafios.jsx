import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Clock, Flame, Info, RotateCcw, Target } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { Button, EmptyState, SlideOver } from "@/components/ui";
import { LoadingState } from "@/components/feedback";
import ChallengePlayer from "@/features/challenges/components/ChallengePlayer/ChallengePlayer";
import ChallengeCover from "@/features/challenges/components/ChallengeCover/ChallengeCover";
import { listChallenges } from "@/features/challenges/services/challengeService";
import { useStreak } from "@/features/streak/streakContext";
import StreakPanel from "@/features/streak/components/StreakPanel";
import StreakOverview from "@/features/streak/components/StreakOverview";
import "./Desafios.css";

const actionOf = (challenge) => {
  if (challenge.done_today) return "Repetir";
  if (challenge.progress.status === "in_progress") return "Continuar";
  if (challenge.progress.status === "completed") return "Repasar";
  return "Empezar";
};

const StatusLine = ({ challenge }) => {
  if (challenge.done_today || challenge.progress.status === "completed") {
    return (
      <span className="desafio-card__status desafio-card__status--done">
        <CheckCircle2 size={14} aria-hidden="true" />
        {challenge.done_today ? "Hecho hoy" : "Completado"} · mejor puntaje {challenge.progress.best_score}
      </span>
    );
  }
  if (challenge.progress.status === "in_progress") return <span className="desafio-card__status">En curso</span>;
  return <span className="desafio-card__status">Nuevo</span>;
};

const ChallengeCard = ({ challenge, onOpen, featured = false }) => (
  <article className={`desafio-card desafio-card--${challenge.cover || "chat"}${featured ? " desafio-card--featured" : ""}${challenge.done_today ? " desafio-card--done" : ""}`}>
    <ChallengeCover cover={challenge.cover} done={challenge.done_today} />
    <div className="desafio-card__body">
      <div className="desafio-card__top">
        <span className="desafio-card__format">{challenge.format} · {challenge.level}</span>
        <span className="desafio-card__time"><Clock size={14} aria-hidden="true" />{challenge.minutes} min</span>
      </div>
      <span className="desafio-card__competency">{challenge.competency}</span>
      <h3 className="desafio-card__title">{challenge.title}</h3>
      <p className="desafio-card__summary">{challenge.summary}</p>
      <div className="desafio-card__foot">
        <StatusLine challenge={challenge} />
        <Button
          size="sm"
          variant={challenge.done_today || challenge.progress.status === "completed" ? "outline" : "primary"}
          aria-label={`${actionOf(challenge)}: ${challenge.title}`}
          onClick={() => onOpen(challenge.id)}
        >
          {actionOf(challenge)}
        </Button>
      </div>
    </div>
  </article>
);

/** Explica en una línea por qué hoy hay uno o varios desafíos. */
const TodayIntro = ({ today }) => {
  const done = today.challenges.filter((item) => item.done_today).length;
  const total = today.challenges.length;
  if (today.mode === "intensive") {
    // Si no quedan tantos desafíos que no haya hecho (nunca se repite uno completado), se dice en la misma línea.
    const missing = Math.max(0, today.per_day - total);
    return (
      <div className="desafios-today__intro desafios-today__intro--intensive">
        <Flame size={18} aria-hidden="true" />
        <p>
          <strong>Modo intensivo</strong> · Tu diagnóstico quedó en {today.latest_score} de {today.threshold} dos veces: hoy te tocan {today.per_day}.
          {missing > 0 && (
            <span className="desafios-today__missing">
              {" "}Por ahora {total === 1 ? "te queda 1 sin hacer" : `te quedan ${total} sin hacer`}; {missing === 1 ? "el otro llegará" : "los otros llegarán"} cuando se publiquen más.
            </span>
          )}
        </p>
        <span className="desafios-today__progress">Llevas {done} de {total}</span>
      </div>
    );
  }
  return (
    <p className="desafios-today__intro">
      Cada día te toca un desafío al azar
      {today.practice_competencies.length ? ", empezando por lo que necesitas reforzar." : "."}
      {done === today.challenges.length && today.challenges.length > 0 && " Ya cumpliste el de hoy: vuelve mañana por otro."}
    </p>
  );
};

/**
 * Desafíos — ejercicios prácticos que el servidor corrige. No se eligen: cada día se asigna uno al azar (o varios en
 * modo intensivo) entre lo que la persona necesita practicar. La racha va arriba, grande, con su calendario a un clic.
 * Abajo quedan los de días anteriores para continuarlos o repasarlos. Al abrir uno, la URL lleva su id.
 */
const Desafios = () => {
  const { challengeId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const streak = useStreak();
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (challengeId) return undefined;
    let cancelled = false;
    listChallenges()
      .then((result) => { if (!cancelled) { setData(result); setError(""); } })
      .catch((cause) => { if (!cancelled) setError(cause.message || "No pudimos cargar los desafíos."); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [challengeId, reloadKey]);

  const open = (id) => navigate(`/employee/desafios/${id}`);

  if (challengeId) {
    return <ChallengePlayer challengeId={challengeId} onExit={() => { setIsLoading(true); navigate("/employee/desafios"); }} />;
  }

  const header = (
    <>
      <SectionHeader
        title="Desafíos"
        subtitle="Practica con situaciones reales de tu trabajo. Cada desafío te dice al instante qué hiciste bien y qué mejorar."
      />
      {streak && (
        <aside className={`desafios-streak${streak.gold_today ? " desafios-streak--gold" : ""}`} aria-label="Tu racha">
          <StreakPanel streak={streak} headingId="desafios-streak-title" variant="hero" onOpenCalendar={streak.days ? () => setCalendarOpen(true) : undefined} />
        </aside>
      )}
      {streak?.days && (
        <SlideOver isOpen={calendarOpen} onClose={() => setCalendarOpen(false)} title="Tu racha" description="Tus días de práctica, mes a mes.">
          <StreakOverview streak={streak} />
        </SlideOver>
      )}
    </>
  );

  if (isLoading) return <LoadingState label="Cargando desafíos…" />;

  if (error) {
    return (
      <div className="desafios-container">
        {header}
        <EmptyState
          icon={<Info size={32} />}
          title="No pudimos cargar los desafíos"
          description={error}
          action={<Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={() => { setIsLoading(true); setReloadKey((key) => key + 1); }}>Reintentar</Button>}
        />
      </div>
    );
  }

  const { today, history } = data;
  const intensive = today.mode === "intensive";
  const single = today.challenges.length === 1;

  return (
    <div className="desafios-container">
      {header}

      {today.challenges.length === 0 && history.length === 0 ? (
        <EmptyState
          variant="soft"
          icon={<Target size={32} />}
          title="Pronto tendrás desafíos aquí"
          description="Estamos preparando ejercicios prácticos para tus competencias. Cuando haya uno publicado, te tocará el primero."
        />
      ) : (
        <>
          {today.challenges.length > 0 && (
            <section className="desafios-today" aria-labelledby="desafios-today-title">
              <h2 id="desafios-today-title" className="desafios-group__title">
                {intensive ? "Tus desafíos de hoy" : "Tu desafío de hoy"}
              </h2>
              <TodayIntro today={today} />
              <div className={single ? "desafios-today__single" : "desafios-grid"}>
                {today.challenges.map((challenge) => (
                  <ChallengeCard key={challenge.id} challenge={challenge} onOpen={open} featured={single} />
                ))}
              </div>
            </section>
          )}

          {today.challenges.length === 0 && (
            <p className="desafios-all-done" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>Ya hiciste todos los desafíos publicados para ti.</strong> Cuando se publiquen nuevos, te tocará uno aquí. Mientras, puedes repasar los anteriores.
              </span>
            </p>
          )}

          {history.length > 0 && (
            <section className="desafios-group" aria-labelledby="desafios-history-title">
              <h2 id="desafios-history-title" className="desafios-group__title">Tus desafíos anteriores</h2>
              <div className="desafios-grid">
                {history.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} onOpen={open} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Desafios;
