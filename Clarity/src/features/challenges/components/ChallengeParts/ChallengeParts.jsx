import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui";
import { CountUp, GrowBar } from "../../motion/Animated";
import "./ChallengeParts.css";

/**
 * Piezas que comparten todos los motores de desafío: la tarjeta de puntaje de la columna izquierda y la tarjeta
 * de resultado al terminar. Así cada ejercicio se ve y se siente igual al cerrar.
 */

const TONES = new Set(["ok", "warn", "err"]);
const toneOf = (tone) => (TONES.has(tone) ? tone : "ok");

/** Tarjeta de puntaje: el avance del intento y, si ya hubo intentos, el historial. */
export const ChallengeScore = ({ label, value, total, note, progress }) => (
  <section className="challenge-shell__card challenge-score" aria-label="Tu puntaje">
    <div className="challenge-score__row">
      <span className="challenge-score__label">{label}</span>
      <span className="challenge-score__value">
        <span key={value} className="motion-pop">{value}</span> <span className="challenge-score__of">/ {total}</span>
      </span>
    </div>
    {note && <p className="challenge-score__note">{note}</p>}
    {progress?.first_score !== null && progress?.first_score !== undefined && (
      <dl className="challenge-score__history">
        <div><dt>Primer intento</dt><dd>{progress.first_score}</dd></div>
        <div><dt>Mejor puntaje</dt><dd>{progress.best_score}</dd></div>
        <div><dt>Intentos</dt><dd>{progress.runs}</dd></div>
      </dl>
    )}
  </section>
);

/**
 * Resultado de un intento: el veredicto, el puntaje (que sube), las barras (que crecen) y las acciones.
 * @param {{ key: string, label: string, count: number, tone: string }[]} bars
 */
export const ChallengeResult = React.forwardRef(({ eyebrow, title, score, text, bars, total, busy, restartLabel, onExit, onRestart }, ref) => (
  <section className="challenge-shell__card challenge-result motion-rise" aria-labelledby="challenge-result-title" ref={ref} tabIndex={-1}>
    <div className="challenge-result__head">
      <div>
        <span className="challenge-score__label">{eyebrow}</span>
        <h2 id="challenge-result-title" className="challenge-result__verdict">{title}</h2>
      </div>
      <span className="challenge-result__score motion-pop">
        <CountUp value={score} /> <span className="challenge-score__of">/ 100</span>
      </span>
    </div>
    <p className="challenge-result__text">{text}</p>

    <ul className="challenge-result__bars">
      {bars.map((item, index) => (
        <li key={item.key}>
          <div className="challenge-result__bar-label">
            <span>{item.label}</span>
            <span className="challenge-result__bar-count">{item.count} de {total}</span>
          </div>
          <div className="challenge-result__track" aria-hidden="true">
            <GrowBar
              className={`challenge-result__fill challenge-result__fill--${toneOf(item.tone)}`}
              percent={total ? Math.round((item.count / total) * 100) : 0}
              delay={index * 120}
            />
          </div>
        </li>
      ))}
    </ul>

    <div className="challenge-result__actions">
      <Button variant="ghost" onClick={onExit}>Volver a Desafíos</Button>
      <Button variant="outline" iconLeft={<RotateCcw size={16} />} loading={busy} onClick={onRestart}>
        {restartLabel}
      </Button>
    </div>
  </section>
));
ChallengeResult.displayName = "ChallengeResult";
