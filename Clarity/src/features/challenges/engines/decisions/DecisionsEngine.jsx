import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui";
import { ChallengeResult, ChallengeScore } from "../../components/ChallengeParts/ChallengeParts";
import { useReducedMotion } from "../../motion/useReveal";
import { useNumberKeys } from "../../motion/useNumberKeys";
import BoardView from "./BoardView";
import SheetView from "./SheetView";
import "./DecisionsEngine.css";

/**
 * Motor "Decisiones": un espacio de trabajo (hoja de cálculo o tablero) y, debajo, la decisión del paso.
 *
 * El ritmo es el de una lección: eliges → un instante de "revisando" → el espacio de trabajo muestra el efecto de
 * tu decisión y aparece el comentario (verde, ámbar o rojo) → "Continuar" → el siguiente paso entra animado.
 * Si la decisión fue un error, al continuar el espacio de trabajo queda corregido para que el ejercicio siga.
 */

const THINKING_MS = 450;
const WORKSPACES = { sheet: SheetView, board: BoardView };
const TONE_ICON = { ok: CircleCheck, warn: TriangleAlert, err: CircleX };
const FIXED_NOTE = {
  sheet: "Al continuar dejamos la hoja corregida para que sigas.",
  board: "Al continuar dejamos el tablero corregido para que sigas.",
};

/** Tarjeta de puntaje de la columna izquierda. */
export const DecisionsAside = ({ view, progress }) => (
  <ChallengeScore label="Mejores decisiones" value={view.best_count} total={view.steps_total} note={view.note} progress={progress} />
);

/** El espacio de trabajo es el protagonista; en el resultado cede alto para que el resumen quepa. */
const Workspace = ({ workspace, marks, tone, resting }) => {
  const View = WORKSPACES[workspace.kind];
  return (
    <section className={`challenge-shell__card decisions-space${resting ? " decisions-space--resting" : ""}`} aria-label="Espacio de trabajo">
      {View ? <View {...{ [workspace.kind]: workspace }} marks={marks} tone={tone} /> : null}
    </section>
  );
};

/** El paso actual: la pregunta y las opciones. Mientras se corrige, la opción elegida queda marcada. */
const StepCard = React.forwardRef(({ step, total, chosen, busy, onChoose }, ref) => (
  <section className="challenge-shell__card decisions-step motion-rise" aria-labelledby="decisions-step-title" ref={ref} tabIndex={-1}>
    <div className="decisions-step__head">
      <span className="decisions-step__eyebrow">Paso {step.step + 1} de {total}</span>
      <h2 id="decisions-step-title" className="decisions-step__title">{step.title}</h2>
    </div>
    <p className="decisions-step__prompt">{step.prompt}</p>
    <div className="decisions-step__options motion-stagger">
      {step.options.map((option, index) => (
        <button
          key={option.id}
          type="button"
          className={`decisions-option${chosen === option.id ? " decisions-option--chosen" : ""}`}
          style={{ "--i": index }}
          disabled={busy || Boolean(chosen)}
          aria-pressed={chosen === option.id}
          onClick={() => onChoose(option)}
        >
          <span className="decisions-option__key" aria-hidden="true">{index + 1}</span>
          <span className="decisions-option__text">{option.text}</span>
        </button>
      ))}
    </div>
    {chosen && <p className="decisions-step__checking" role="status">Revisando tu decisión…</p>}
  </section>
));
StepCard.displayName = "StepCard";

/** El comentario de la decisión recién tomada, con la mejor opción si no fue esa. */
const FeedbackCard = React.forwardRef(({ item, corrected, fixedNote, isLast, onContinue }, ref) => {
  const Icon = TONE_ICON[item.tone] || CircleCheck;
  return (
    <section className={`challenge-shell__card decisions-feedback decisions-feedback--${item.tone} motion-rise`} aria-live="polite">
      <div className="decisions-feedback__head">
        <Icon size={22} aria-hidden="true" className="decisions-feedback__icon motion-pop" />
        <h2 className="decisions-feedback__label">{item.label}</h2>
      </div>
      <p className="decisions-feedback__choice">Elegiste: <strong>{item.choice}</strong></p>
      <p className="decisions-feedback__text">{item.feedback}</p>
      {item.best && <p className="decisions-feedback__best"><span>La mejor opción:</span> {item.best}</p>}
      {corrected && <p className="decisions-feedback__fix">{fixedNote}</p>}
      <div className="decisions-feedback__actions">
        <Button ref={ref} variant="primary" iconRight={<ArrowRight size={16} />} onClick={onContinue}>
          {isLast ? "Ver resultado" : "Continuar"}
        </Button>
      </div>
    </section>
  );
});
FeedbackCard.displayName = "FeedbackCard";

export const DecisionsMain = ({ view, busy, onAnswer, onRestart, onExit, onFinished }) => {
  const reduced = useReducedMotion();
  const answered = view.answered.length;
  const [seen, setSeen] = useState(answered); // respuestas que ya se mostraron
  const [wasBusy, setWasBusy] = useState(busy);
  const [choice, setChoice] = useState(null); // { step, id, snapshot } mientras el servidor corrige
  const [thinking, setThinking] = useState(false);
  const [reviewing, setReviewing] = useState(null); // índice del paso cuyo comentario se está leyendo
  const stepRef = useRef(null);
  const continueRef = useRef(null);
  const resultRef = useRef(null);

  // Ajustes durante el render (sin efectos, así nunca se pinta un paso adelantado):
  //  - llegó una respuesta nueva: un instante de "revisando" y después el comentario;
  //  - el intento se reinició: se vuelve al primer paso;
  //  - el envío terminó sin respuesta nueva (no se pudo guardar): la opción vuelve a quedar libre.
  if (answered !== seen) {
    setSeen(answered);
    if (answered > seen) setThinking(true);
    else {
      setChoice(null);
      setThinking(false);
      setReviewing(null);
    }
  }
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy && answered === seen && choice) setChoice(null);
  }
  const fresh = answered > seen;

  useEffect(() => {
    if (!thinking) return undefined;
    const timer = setTimeout(() => {
      setThinking(false);
      setChoice(null);
      setReviewing(answered - 1);
    }, reduced ? 0 : THINKING_MS);
    return () => clearTimeout(timer);
  }, [thinking, answered, reduced]);

  const phase = reviewing !== null && !fresh && !thinking ? "review"
    : choice || fresh || thinking ? "checking"
      : view.result ? "result" : "step";

  useEffect(() => {
    if (phase === "review") continueRef.current?.focus({ preventScroll: true });
    if (phase === "step" && answered > 0) stepRef.current?.focus({ preventScroll: true });
    if (phase === "result") resultRef.current?.focus({ preventScroll: true });
  }, [phase, answered]);

  useEffect(() => { if (phase === "result") onFinished?.(); }, [phase, onFinished]);

  const choose = (option) => {
    if (busy || choice) return;
    setChoice({ step: view.current.step, id: option.id, snapshot: { current: view.current, workspace: shownWorkspace, marks: shownMarks } });
    onAnswer({ step: view.current.step, option: option.id });
  };

  const goOn = () => setReviewing(null);

  // Qué se ve en el espacio de trabajo en cada momento.
  const settled = view.corrected_workspace || view.workspace;
  let shownWorkspace = settled;
  let shownMarks = view.current?.marks || [];
  let tone = "focus";
  if (phase === "review") {
    const item = view.answered[reviewing];
    shownWorkspace = view.workspace;
    shownMarks = item.marks;
    tone = item.tone;
  } else if (phase === "checking" && choice) {
    shownWorkspace = choice.snapshot.workspace;
    shownMarks = choice.snapshot.marks;
  } else if (phase === "result") {
    shownMarks = [];
  }

  const stepShown = phase === "checking" ? choice?.snapshot.current : phase === "step" ? view.current : null;
  useNumberKeys({
    enabled: phase === "step" && !busy && Boolean(view.current),
    count: view.current?.options.length || 0,
    onPick: (index) => choose(view.current.options[index]),
    onEnter: null,
  });
  useNumberKeys({ enabled: phase === "review", count: 0, onEnter: goOn });

  const reviewItem = phase === "review" ? view.answered[reviewing] : null;
  const isLastReview = reviewItem && reviewing === view.steps_total - 1;

  return (
    <>
      <Workspace workspace={shownWorkspace} marks={shownMarks} tone={tone} resting={phase === "result"} />

      {stepShown && (
        <StepCard
          key={stepShown.step}
          ref={stepRef}
          step={stepShown}
          total={view.steps_total}
          chosen={phase === "checking" ? choice?.id : null}
          busy={busy}
          onChoose={choose}
        />
      )}

      {reviewItem && (
        <FeedbackCard
          key={`feedback-${reviewing}`}
          ref={continueRef}
          item={reviewItem}
          corrected={Boolean(view.corrected_workspace) && reviewing === answered - 1}
          fixedNote={FIXED_NOTE[view.workspace.kind] || "Al continuar lo dejamos corregido para que sigas."}
          isLast={isLastReview}
          onContinue={goOn}
        />
      )}

      {phase === "result" && view.result && (
        <ChallengeResult
          ref={resultRef}
          eyebrow="Tu resultado"
          title={view.result.outcome.label}
          score={view.result.score}
          text={view.result.outcome.text}
          bars={view.result.tally.map((item) => ({ key: item.grade, label: item.label, count: item.count, tone: item.tone }))}
          total={view.steps_total}
          busy={busy}
          restartLabel="Repetir el desafío"
          onExit={onExit}
          onRestart={onRestart}
        />
      )}
    </>
  );
};
