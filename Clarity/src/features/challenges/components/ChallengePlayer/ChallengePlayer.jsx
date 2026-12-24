import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Info, RotateCcw } from "lucide-react";
import { Alert, LoadingState } from "@/components/feedback";
import { Button, EmptyState } from "@/components/ui";
import ChallengeShell from "../ChallengeShell/ChallengeShell";
import ChallengeIntro from "../ChallengeIntro/ChallengeIntro";
import ChallengeContextDrawer from "../ChallengeContextDrawer/ChallengeContextDrawer";
import { CHALLENGE_ENGINES } from "../../engines";
import { answerChallenge, getChallenge, previewChallenge, restartChallenge } from "../../services/challengeService";
import { notifyPractice } from "@/features/streak/services/streakService";

/**
 * Juega un desafío. En modo "learner" cada respuesta se guarda (el servidor corrige y registra); en modo
 * "preview" (Developer) el servidor corrige la secuencia completa sin guardar nada.
 *
 * @param {string} challengeId
 * @param {"learner" | "preview"} mode
 * @param {func} onExit - Volver a la lista
 */
const ChallengePlayer = ({ challengeId, mode = "learner", onExit }) => {
  const preview = mode === "preview";
  const [challenge, setChallenge] = useState(null);
  const [learner, setLearner] = useState(null);
  const [answers, setAnswers] = useState([]); // solo en vista previa: la secuencia que se vuelve a corregir
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [started, setStarted] = useState(false); // la portada se muestra solo en un intento sin empezar
  const [contextOpen, setContextOpen] = useState(false);
  const runsSeen = useRef(null); // intentos terminados que ya se contaron para la racha

  useEffect(() => {
    let cancelled = false;
    const request = preview ? previewChallenge(challengeId, []) : getChallenge(challengeId);
    request
      .then((data) => {
        if (cancelled) return;
        setChallenge(data.challenge);
        setLearner(data.learner || null);
        setAnswers([]);
        runsSeen.current = data.challenge?.progress?.runs ?? 0;
        const view = data.challenge?.view;
        setStarted(Boolean(view?.result || view?.transcript?.length || view?.answered?.length));
        setLoadError("");
      })
      .catch((cause) => { if (!cancelled) setLoadError(cause.message || "No pudimos cargar el desafío."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [challengeId, preview, reloadKey]);

  const run = useCallback(async (action) => {
    setBusy(true);
    setActionError("");
    try {
      const data = await action();
      setChallenge(data.challenge);
    } catch (cause) {
      setActionError(cause.message || "No pudimos registrar tu respuesta. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleAnswer = (input) => run(async () => {
    if (!preview) return answerChallenge(challengeId, learner, input);
    const next = [...answers, input];
    const data = await previewChallenge(challengeId, next);
    setAnswers(next);
    return data;
  });

  const handleRestart = () => run(async () => {
    if (!preview) return restartChallenge(challengeId, learner);
    const data = await previewChallenge(challengeId, []);
    setAnswers([]);
    return data;
  });

  // Cuando el resultado de un intento recién terminado ya se mostró, cuenta para la racha (no en vista previa).
  const runs = challenge?.progress?.runs ?? 0;
  const handleFinished = useCallback(() => {
    if (preview || runsSeen.current === null || runs <= runsSeen.current) return;
    runsSeen.current = runs;
    notifyPractice();
  }, [preview, runs]);

  if (loading) return <LoadingState label="Cargando el desafío…" />;

  const engine = challenge && CHALLENGE_ENGINES[challenge.engine];
  if (loadError || !engine) {
    return (
      <EmptyState
        icon={<Info size={32} />}
        title="No pudimos abrir este desafío"
        description={loadError || "Este desafío necesita una versión más reciente de Clarity. Recarga la página."}
        action={(
          <div className="challenge-player__actions">
            <Button variant="ghost" onClick={onExit}>Volver a Desafíos</Button>
            <Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }}>Reintentar</Button>
          </div>
        )}
      />
    );
  }

  const { Main } = engine;
  const { view } = challenge;
  const segments = engine.segments(view);
  const finished = Boolean(view.result);
  const decisions = challenge.engine === "decisions";
  return (
    <ChallengeShell
      label={`Desafío: ${challenge.title}`}
      segments={finished ? { total: 1, done: 1 } : started ? segments : { total: 1, done: 0 }}
      stepLabel={started ? engine.stepLabel(view) : "Sin empezar"}
      phase={!started ? "Portada" : finished ? "Resultado" : engine.phase}
      wide={decisions && started && !finished}
      onExit={onExit}
      exitLabel={preview ? "Salir de la vista previa" : "Salir del desafío"}
      tag={preview && (
        <p className="challenge-shell__tag" title="Así lo verá cada persona. Se corrige igual, pero no se guarda nada.">
          <Eye size={14} aria-hidden="true" />
          <span>Vista previa · no se guarda</span>
        </p>
      )}
    >
      {actionError && <Alert variant="danger">{actionError}</Alert>}
      {!started ? (
        <>
          <ChallengeIntro challenge={challenge} onStart={() => setStarted(true)} onContext={() => setContextOpen(true)} />
          <ChallengeContextDrawer
            isOpen={contextOpen}
            challenge={challenge}
            onClose={() => setContextOpen(false)}
            onStart={() => { setContextOpen(false); setStarted(true); }}
          />
        </>
      ) : (
        <>
          {!finished && (decisions ? (
            <>
              <h1 className="challenge-full__title">{challenge.title}</h1>
              <p className="challenge-full__lead">{challenge.intro}</p>
            </>
          ) : <h1 className="challenge-full__title--hidden">{challenge.title}</h1>)}
          <Main
            key={`${challenge.id}:${challenge.version}`}
            view={view}
            progress={challenge.progress}
            busy={busy}
            onAnswer={handleAnswer}
            onRestart={handleRestart}
            onExit={onExit}
            onFinished={handleFinished}
          />
        </>
      )}
    </ChallengeShell>
  );
};

export default ChallengePlayer;
