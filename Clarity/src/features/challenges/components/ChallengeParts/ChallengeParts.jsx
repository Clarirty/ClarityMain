import React from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui";
import "./ChallengeParts.css";

/**
 * El resultado de un intento, igual en todos los motores: el veredicto, qué se hizo bien, qué mejorar y, si ya hubo
 * intentos, el historial de puntajes.
 *
 * @param {string[]} good    - Lo que salió bien (comentarios de las decisiones acertadas)
 * @param {string[]} improve - Lo que se puede mejorar
 */
export const ChallengeResult = React.forwardRef(({ eyebrow, title, score, text, good = [], improve = [], progress, busy, restartLabel = "Repetir", onExit, onRestart }, ref) => (
  <section className="challenge-result motion-rise" aria-labelledby="challenge-result-title" ref={ref} tabIndex={-1}>
    <h2 id="challenge-result-title" className="challenge-full__title">{title}</h2>
    <p className="challenge-full__lead">{eyebrow} · {score} de 100</p>
    {text && <p className="challenge-result__text">{text}</p>}

    {good.length > 0 && <ResultList title="Qué hiciste bien" items={good} tone="ok" icon={CheckCircle2} />}
    {improve.length > 0 && <ResultList title="Qué mejorar" items={improve} tone="warn" icon={CircleAlert} />}

    {progress?.first_score !== null && progress?.first_score !== undefined && (
      <dl className="challenge-result__history">
        <div><dt>Primer intento</dt><dd>{progress.first_score}</dd></div>
        <div><dt>Mejor puntaje</dt><dd>{progress.best_score}</dd></div>
        <div><dt>Intentos</dt><dd>{progress.runs}</dd></div>
      </dl>
    )}

    <div className="challenge-result__actions">
      <Button size="lg" onClick={onExit}>Terminar</Button>
      <Button size="lg" variant="ghost" loading={busy} onClick={onRestart}>{restartLabel}</Button>
    </div>
  </section>
));
ChallengeResult.displayName = "ChallengeResult";

const ResultList = ({ title, items, tone, icon: Icon }) => (
  <div className={`challenge-result__box challenge-result__box--${tone}`}>
    <h3>{title}</h3>
    <ul>
      {items.map((item, index) => <li key={`${index}-${item}`}><Icon size={16} aria-hidden="true" /><span>{item}</span></li>)}
    </ul>
  </div>
);
