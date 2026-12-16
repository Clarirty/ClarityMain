import React from "react";
import { ArrowLeft } from "lucide-react";
import "./ChallengeShell.css";

/**
 * Estructura común de todo desafío: ocupa el alto de la pantalla sin que la página haga scroll. Arriba la barra
 * (salir, competencia, avance); a la izquierda el enunciado y el puntaje; a la derecha el ejercicio, que reparte el
 * alto que queda (el chat, por ejemplo, tiene su propio scroll). En pantallas pequeñas vuelve al flujo normal.
 *
 * @param {object}  challenge - Detalle del desafío que manda el servidor
 * @param {{total: number, done: number}} segments - Avance dentro del intento
 * @param {string}  stepLabel - Texto del avance ("Escena 2 de 3")
 * @param {node}    tag       - Etiqueta discreta en la barra (por ejemplo, "Vista previa")
 * @param {string}  exitLabel - Texto del botón de salida
 * @param {node}    aside     - Tarjeta de puntaje del motor
 * @param {node}    children  - El ejercicio
 * @param {func}    onExit    - Volver a la lista
 */
const ChallengeShell = ({ challenge, segments, stepLabel, tag, exitLabel = "Salir del desafío", aside, children, onExit }) => (
  <div className="challenge-shell">
    <div className="challenge-shell__bar">
      <button type="button" className="challenge-shell__exit" onClick={onExit}>
        <ArrowLeft size={16} aria-hidden="true" />
        {exitLabel}
      </button>
      <span className="challenge-shell__crumb">{challenge.competency}</span>
      {tag}
      <div className="challenge-shell__progress">
        <span className="challenge-shell__step">{stepLabel}</span>
        <div className="challenge-shell__segments" aria-hidden="true">
          {Array.from({ length: segments.total }, (_, index) => (
            <span
              key={index}
              className={[
                "challenge-shell__segment",
                index < segments.done && "challenge-shell__segment--done",
                index === segments.done && "challenge-shell__segment--current",
              ].filter(Boolean).join(" ")}
            />
          ))}
        </div>
      </div>
    </div>

    <div className="challenge-shell__layout">
      <div className="challenge-shell__side">
        <section className="challenge-shell__card challenge-brief" aria-labelledby="challenge-title">
          <div className="challenge-brief__meta">
            <span className="challenge-brief__format">{challenge.format}</span>
            <span className="challenge-brief__level">{challenge.level} · {challenge.minutes} min</span>
          </div>
          <h1 id="challenge-title" className="challenge-brief__title">{challenge.title}</h1>
          <p className="challenge-brief__intro">{challenge.intro}</p>

          <div className="challenge-brief__group">
            <h2 className="challenge-brief__label">Tu tarea</h2>
            <ol className="challenge-brief__tasks">
              {challenge.tasks.map((task, index) => (
                <li key={task}>
                  <span className="challenge-brief__number" aria-hidden="true">{index + 1}</span>
                  <span>{task}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="challenge-brief__group">
            <h2 className="challenge-brief__label">Qué evaluamos</h2>
            <ul className="challenge-brief__criteria">
              {challenge.evaluates.map((criterion) => <li key={criterion}>{criterion}</li>)}
            </ul>
          </div>
        </section>

        {aside}
      </div>

      <div className="challenge-shell__main">{children}</div>
    </div>
  </div>
);

export default ChallengeShell;
