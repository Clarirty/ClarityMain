import React from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, SlideOver } from "@/components/ui";
import { RowsSkeleton } from "@/components/feedback";
import "./ChallengeContextDrawer.css";

/**
 * Contexto de un desafío en un panel lateral: la situación, lo que hay que lograr y sus datos.
 *
 * @param {object|null} challenge - El detalle; null mientras llega
 * @param {string} error          - Si no se pudo cargar
 * @param {string} actionLabel    - "Empezar", "Continuar"…
 */
const ChallengeContextDrawer = ({ isOpen, challenge, error, actionLabel = "Empezar", onClose, onStart }) => (
  <SlideOver
    isOpen={isOpen}
    onClose={onClose}
    title="Contexto del desafío"
    footer={<>
      <Button variant="outline" onClick={onClose}>Cerrar</Button>
      <Button onClick={onStart}>{actionLabel}</Button>
    </>}
  >
    {error ? <p className="challenge-context__error" role="alert">{error}</p> : !challenge ? <RowsSkeleton label="Cargando el contexto…" rows={4} /> : (
      <div className="challenge-context">
        <p>{challenge.intro}</p>
        <h4>Lo que necesitas lograr</h4>
        <ul>
          {(challenge.tasks || []).map((task) => <li key={task}><CheckCircle2 size={16} aria-hidden="true" /><span>{task}</span></li>)}
        </ul>
        <dl>
          <div><dt>Competencia</dt><dd>{challenge.competency}</dd></div>
          <div><dt>Nivel</dt><dd>{challenge.level}</dd></div>
          <div><dt>Duración</dt><dd>{challenge.minutes} min</dd></div>
          {challenge.evaluates?.length > 0 && <div><dt>Evaluamos</dt><dd>{challenge.evaluates.join(" · ")}</dd></div>}
        </dl>
      </div>
    )}
  </SlideOver>
);

export default ChallengeContextDrawer;
