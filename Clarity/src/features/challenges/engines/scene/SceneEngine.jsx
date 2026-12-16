import React, { useEffect, useRef, useState } from "react";
import { ChallengeResult, ChallengeScore } from "../../components/ChallengeParts/ChallengeParts";
import TypingDots from "../../motion/TypingDots";
import { useNumberKeys } from "../../motion/useNumberKeys";
import { scrollToEnd, TYPING_MS, useReveal } from "../../motion/useReveal";
import "./SceneEngine.css";

/**
 * Motor "Escena" (habilidades blandas): un chat en el que la persona elige qué responder. Tras cada elección
 * aparece la reacción del personaje y el comentario de qué pasó; al final, el estilo predominante.
 * Todo lo que se ve aquí ya lo reveló el servidor: las opciones del paso actual llegan sin su estilo.
 *
 * La conversación se revela como un chat real: el personaje "escribe" un segundo antes de cada mensaje y los
 * mensajes llegan uno a uno. Las opciones aparecen cuando la conversación terminó de llegar.
 */

const TONE_CLASS = { ok: "ok", warn: "warn", err: "err" };
const COACH_MS = 650;
const PAUSE_MS = 400;

/** Tarjeta de puntaje de la columna izquierda. */
export const SceneAside = ({ view, progress }) => (
  <ChallengeScore
    label={`Respuestas con estilo ${view.target_label.toLowerCase()}`}
    value={view.target_count}
    total={view.steps_total}
    note={view.note}
    progress={progress}
  />
);

const Message = ({ side, who, children }) => (
  <div className={`scene-msg scene-msg--${side} motion-rise`}>
    {who && <span className="scene-msg__who">{who}</span>}
    <span>{children}</span>
  </div>
);

/**
 * La conversación como una lista que se revela en orden: el mensaje del personaje (tras "escribiendo…"), la
 * respuesta de la persona, la reacción (otra vez "escribiendo…") y el comentario de qué pasó.
 */
const chatItems = (view) => {
  const items = [];
  for (const turn of view.transcript) {
    items.push({ key: `m${turn.step}`, kind: "npc", who: turn.who, text: turn.message, delay: TYPING_MS, typing: true });
    items.push({ key: `a${turn.step}`, kind: "me", text: turn.answer });
    items.push({ key: `r${turn.step}`, kind: "npc", who: turn.who, text: turn.reply, delay: TYPING_MS, typing: true });
    items.push({ key: `c${turn.step}`, kind: "coach", coach: turn.coach, delay: COACH_MS });
  }
  if (view.current) {
    items.push({ key: `m${view.current.step}`, kind: "npc", who: view.current.who, text: view.current.message, delay: TYPING_MS + PAUSE_MS, typing: true });
  }
  return items;
};

const ChatItem = ({ item }) => {
  if (item.kind === "coach") {
    return (
      <div className={`scene-coach scene-coach--${TONE_CLASS[item.coach.tone]} motion-rise`}>
        <span className="scene-msg__who">Qué pasó</span>
        <span>{item.coach.text}</span>
      </div>
    );
  }
  return <Message side={item.kind === "me" ? "me" : "npc"} who={item.who}>{item.text}</Message>;
};

/** El chat, las opciones del paso actual o el resultado. */
export const SceneMain = ({ view, busy, onAnswer, onRestart, onExit, onFinished }) => {
  const optionsRef = useRef(null);
  const chatRef = useRef(null);
  const [pending, setPending] = useState(null); // la respuesta elegida mientras el servidor la corrige
  const items = chatItems(view);
  // Una escena nueva arranca con el primer mensaje "escribiéndose"; una que ya iba se muestra completa.
  const { shown, waiting, done, reduced } = useReveal(items, { startAt: view.transcript.length ? items.length : 0 });
  const answered = view.transcript.length;
  const showPending = Boolean(pending && view.current && pending.step === view.current.step);
  const ready = done && !showPending;

  // Cuando termina el envío (bien o mal), la respuesta provisional se retira: si se guardó, ya está en el chat.
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy && pending) setPending(null);
  }

  // Con cada mensaje nuevo (o "escribiendo…") el chat baja hasta el último, sin mover la página.
  useEffect(() => { scrollToEnd(chatRef.current, reduced); }, [shown, waiting, showPending, reduced]);

  // Al terminar de revelarse, el foco pasa a las opciones nuevas (o al resultado) para seguir con el teclado.
  useEffect(() => {
    if (ready && answered > 0) optionsRef.current?.focus({ preventScroll: true });
  }, [ready, answered]);

  const finishedShown = ready && Boolean(view.result);
  useEffect(() => { if (finishedShown) onFinished?.(); }, [finishedShown, onFinished]);

  const choose = (option) => {
    if (busy || pending) return;
    setPending({ step: view.current.step, text: option.text });
    onAnswer({ step: view.current.step, option: option.id });
  };

  // 1, 2, 3… eligen la respuesta con el teclado.
  useNumberKeys({
    enabled: Boolean(view.current) && ready && !busy,
    count: view.current?.options.length || 0,
    onPick: (index) => choose(view.current.options[index]),
  });

  return (
    <>
      <section className="challenge-shell__card scene-chat-card" aria-label={view.channel}>
        <div className="scene-chat-card__head">
          <h2 className="scene-chat-card__title">{view.channel}</h2>
          <span className="scene-chat-card__who">{view.participants}</span>
        </div>
        <div className="scene-chat" role="log" aria-live="polite" ref={chatRef} tabIndex={0} aria-label={`Conversación: ${view.channel}`}>
          {items.slice(0, shown).map((item) => <ChatItem key={item.key} item={item} />)}
          {showPending && <Message side="me">{pending.text}</Message>}
          {waiting?.typing && (
            <div className="scene-msg scene-msg--npc scene-msg--typing motion-rise">
              <span className="scene-msg__who">{waiting.who}</span>
              <TypingDots label={`${waiting.who} está escribiendo…`} />
            </div>
          )}
        </div>
      </section>

      {view.current && ready && (
        <section className="challenge-shell__card scene-options motion-rise" aria-labelledby="scene-options-title" ref={optionsRef} tabIndex={-1}>
          <h2 id="scene-options-title" className="scene-options__title">¿Qué respondes?</h2>
          <div className="scene-options__list motion-stagger">
            {view.current.options.map((option, index) => (
              <button
                key={option.id}
                type="button"
                className="scene-option"
                style={{ "--i": index }}
                disabled={busy}
                onClick={() => choose(option)}
              >
                <span className="scene-option__number" aria-hidden="true">{index + 1}</span>
                <span>{option.text}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {view.current && !ready && (
        <p className="scene-wait">{showPending ? "Enviando tu respuesta…" : "Lee la conversación…"}</p>
      )}

      {view.result && ready && (
        <ChallengeResult
          ref={optionsRef}
          eyebrow="Tu estilo predominante"
          title={view.result.verdict.label}
          score={view.result.score}
          text={view.result.verdict.text}
          bars={view.result.counts.map((item) => ({ key: item.style, label: item.label, count: item.count, tone: item.tone }))}
          total={view.steps_total}
          busy={busy}
          restartLabel="Repetir la escena"
          onExit={onExit}
          onRestart={onRestart}
        />
      )}
    </>
  );
};
