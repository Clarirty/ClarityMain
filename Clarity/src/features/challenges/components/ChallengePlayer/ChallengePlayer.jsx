import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Info, RotateCcw } from "lucide-react";
import { Alert, LoadingState } from "@/components/feedback";
import { Button, EmptyState } from "@/components/ui";
import ChallengeShell from "../ChallengeShell/ChallengeShell";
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

  const { Main, Aside } = engine;
  return (
    <ChallengeShell
      challenge={challenge}
      segments={engine.segments(challenge.view)}
      stepLabel={engine.stepLabel(challenge.view)}
      onExit={onExit}
      exitLabel={preview ? "Salir de la vista previa" : "Salir del desafío"}
      tag={preview && (
        <span className="challenge-shell__tag" title="Así lo verá cada persona. Se corrige igual, pero no se guarda nada.">
          <Eye size={14} aria-hidden="true" />
          Vista previa · no se guarda
        </span>
      )}
      aside={<Aside view={challenge.view} progress={challenge.progress} />}
    >
      {actionError && <Alert variant="danger">{actionError}</Alert>}
      <Main
        key={`${challenge.id}:${challenge.version}`}
        view={challenge.view}
        busy={busy}
        onAnswer={handleAnswer}
        onRestart={handleRestart}
        onExit={onExit}
        onFinished={handleFinished}
      />
    </ChallengeShell>
  );
};

export default ChallengePlayer;
