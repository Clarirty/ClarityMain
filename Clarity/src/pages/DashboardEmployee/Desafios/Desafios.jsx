import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Clock, Flame, LoaderCircle, Minus, Zap } from "lucide-react";
import { SectionBlock } from "@/components/layout";
import { Badge, Button, EmptyState, SlideOver } from "@/components/ui";
import { LoadError, Skeleton } from "@/components/feedback";
import ChallengePlayer from "@/features/challenges/components/ChallengePlayer/ChallengePlayer";
import ChallengeContextDrawer from "@/features/challenges/components/ChallengeContextDrawer/ChallengeContextDrawer";
import { getChallenge, listChallenges } from "@/features/challenges/services/challengeService";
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

/** Estado del desafío: hecho, en curso (o a medias de otro día), pendiente de hoy o sin empezar. */
const StatusBadge = ({ challenge, today }) => {
  const [variant, Icon, label] = challenge.done_today || challenge.progress.status === "completed"
    ? ["success", CheckCircle2, challenge.done_today ? "Hecho hoy" : "Completado"]
    : challenge.progress.status === "in_progress"
      ? today ? ["info", LoaderCircle, "En curso"] : ["neutral", Minus, "Sin terminar"]
      : today ? ["warning", Clock, "Pendiente"] : ["neutral", Minus, "Sin empezar"];
  return <Badge variant={variant} dot={false}><Icon size={12} aria-hidden="true" />{label}</Badge>;
};

const DAY = 86400000;
/** "Ayer", "Lunes" o "18 dic": cuándo se terminó. */
const whenLabel = (value, now) => {
  if (!value) return null;
  const days = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(value).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 7) {
    const name = new Intl.DateTimeFormat("es-CO", { weekday: "long" }).format(new Date(value));
    return name.charAt(0).toLocaleUpperCase("es") + name.slice(1);
  }
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" }).format(new Date(value)).replace(" de ", " ").replace(".", "");
};

const ChallengeCard = ({ challenge, today = false, onOpen, onContext }) => {
  const [now] = useState(() => Date.now());
  const finished = challenge.done_today || challenge.progress.status === "completed";
  const when = today ? null : whenLabel(challenge.progress.completed_at, now);
  return (
    <article className={`desafio-card${challenge.done_today ? " desafio-card--done" : ""}`}>
      <div className="desafio-card__top">
        <Badge variant="neutral" dot={false}>{challenge.format}</Badge>
        <StatusBadge challenge={challenge} today={today} />
      </div>
      <h3 className="desafio-card__title">{challenge.title}</h3>
      <p className="desafio-card__meta">
        {when && <>{when} · </>}{challenge.minutes} min
        {finished && <> · <span className="desafio-card__score">mejor puntaje {challenge.progress.best_score}</span></>}
      </p>
      <div className="desafio-card__foot">
        <Button
          size="sm"
          variant={finished || challenge.progress.status === "in_progress" ? "outline" : "primary"}
          aria-label={`${actionOf(challenge)}: ${challenge.title}`}
          onClick={() => onOpen(challenge.id)}
        >
          {actionOf(challenge)}
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Ver contexto: ${challenge.title}`} onClick={() => onContext(challenge)}>Ver contexto</Button>
      </div>
    </article>
  );
};

/** Explica en una línea por qué hoy hay uno o varios desafíos. */
const TodayIntro = ({ today }) => {
  const done = today.challenges.filter((item) => item.done_today).length;
  const total = today.challenges.length;
  if (today.mode === "intensive") {
    // Si no quedan tantos desafíos que no haya hecho (nunca se repite uno completado), se dice en la misma línea.
    const missing = Math.max(0, today.per_day - total);
    return (
      <div className="desafios-today__intro desafios-today__intro--intensive">
        <Flame size={16} aria-hidden="true" />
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
  const [context, setContext] = useState(null); // { card, challenge, error } del desafío cuyo contexto se está viendo

  const openContext = (card) => {
    setContext({ card, challenge: null, error: "" });
    getChallenge(card.id)
      .then((result) => setContext((current) => (current?.card.id === card.id ? { ...current, challenge: result.challenge } : current)))
      .catch((cause) => setContext((current) => (current?.card.id === card.id ? { ...current, error: cause.message || "No pudimos cargar el contexto." } : current)));
  };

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
    <header className="desafios-head">
      <h1>Desafíos</h1>
      <p>Cinco minutos al día para practicar tu cargo.</p>
    </header>
  );

  // La racha va al lado de lo de hoy (abajo en pantallas angostas).
  const streakBlock = streak ? (
    <>
      <SectionBlock title="Tu racha" className="desafios-streak">
        <div className={`desafios-streak__card${streak.gold_today ? " desafios-streak__card--gold" : ""}`}>
          <StreakPanel streak={streak} headingId="desafios-streak-title" onOpenCalendar={streak.days ? () => setCalendarOpen(true) : undefined} />
        </div>
      </SectionBlock>
      {streak.days && (
        <SlideOver isOpen={calendarOpen} onClose={() => setCalendarOpen(false)} title="Tu racha" footer={<Button variant="outline" onClick={() => setCalendarOpen(false)}>Cerrar</Button>}>
          <StreakOverview streak={streak} />
        </SlideOver>
      )}
    </>
  ) : null;

  if (isLoading) return (
    <div className="desafios-container">
      {header}
      <div className="desafios-skeleton" role="status" aria-label="Cargando desafíos…">{[0, 1, 2].map((key) => <Skeleton key={key} height={140} />)}</div>
    </div>
  );

  if (error) {
    return (
      <div className="desafios-container">
        {header}
        <div className="load-error-card">
          <LoadError
            title="No pudimos cargar tus desafíos"
            description={`${error} Lo que ya guardaste está a salvo; intenta de nuevo.`}
            onRetry={() => { setIsLoading(true); setReloadKey((key) => key + 1); }}
          />
        </div>
      </div>
    );
  }

  const { today, history } = data;
  const intensive = today.mode === "intensive";

  return (
    <div className="desafios-container">
      {header}

      {today.challenges.length === 0 && history.length === 0 ? (
        <div className="desafios-empty">
          <EmptyState
            icon={<Zap size={24} />}
            title="Pronto tendrás desafíos aquí"
            description="Estamos preparando ejercicios prácticos para tus competencias. Cuando haya uno publicado, te tocará el primero."
          />
        </div>
      ) : null}
      {today.challenges.length === 0 && history.length === 0 ? streakBlock : (
        <>
          <div className="desafios-split">
            {today.challenges.length > 0 ? (
              <SectionBlock title="Para hoy" className="desafios-today">
                {intensive && <TodayIntro today={today} />}
                <div className="desafios-today__list">
                  {today.challenges.map((challenge) => (
                    <ChallengeCard key={challenge.id} challenge={challenge} today onOpen={open} onContext={openContext} />
                  ))}
                </div>
              </SectionBlock>
            ) : (
              <SectionBlock title="Para hoy" className="desafios-today">
                <p className="desafios-all-done" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    <strong>Ya hiciste todos los desafíos publicados para ti.</strong> Cuando se publiquen nuevos, te tocará uno aquí. Mientras, puedes repasar los anteriores.
                  </span>
                </p>
              </SectionBlock>
            )}
            {streakBlock}
          </div>

          {history.length > 0 && (
            <SectionBlock title="Tus desafíos anteriores" className="desafios-group">
              <div className="desafios-grid">
                {history.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} onOpen={open} onContext={openContext} />)}
              </div>
            </SectionBlock>
          )}
        </>
      )}
      <ChallengeContextDrawer
        isOpen={Boolean(context)}
        challenge={context?.challenge}
        error={context?.error}
        actionLabel={context ? actionOf(context.card) : undefined}
        onClose={() => setContext(null)}
        onStart={() => { const id = context.card.id; setContext(null); open(id); }}
      />
    </div>
  );
};

export default Desafios;
