import React from "react";
import { Badge, Button } from "@/components/ui";
import "./ChallengeIntro.css";

/** Portada antes de empezar: de qué trata, qué se practica y cuál es la tarea. */
const ChallengeIntro = ({ challenge, onStart, onContext }) => (
  <div className="challenge-intro">
    <div className="challenge-intro__tags">
      <Badge variant="neutral">{challenge.format}</Badge>
      <Badge variant="neutral">{challenge.minutes} min</Badge>
    </div>
    <h1 className="challenge-full__title">{challenge.title}</h1>
    <p className="challenge-full__lead">{challenge.intro}</p>
    <dl className="challenge-intro__facts">
      <div><dt>Practicas</dt><dd>{challenge.competency}</dd></div>
      <div><dt>Tu objetivo</dt><dd>{(challenge.tasks || []).map((task) => <span key={task}>{task}</span>)}</dd></div>
    </dl>
    <div className="challenge-intro__actions">
      <Button size="lg" onClick={onStart}>Comenzar</Button>
      <Button size="lg" variant="ghost" onClick={onContext}>Ver contexto</Button>
    </div>
  </div>
);

export default ChallengeIntro;
