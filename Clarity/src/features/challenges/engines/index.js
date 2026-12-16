import { DecisionsAside, DecisionsMain } from "./decisions/DecisionsEngine";
import { decisionsSegments, decisionsStepLabel } from "./decisions/decisionsProgress";
import { SceneAside, SceneMain } from "./scene/SceneEngine";
import { sceneSegments, sceneStepLabel } from "./scene/sceneProgress";

/**
 * Motores de desafío del frontend, por el mismo nombre que usa el backend (services/challenges/engines).
 * Cada uno dibuja su ejercicio (`Main`), su tarjeta de puntaje (`Aside`) y su avance en la barra.
 */
export const CHALLENGE_ENGINES = {
  scene: { Main: SceneMain, Aside: SceneAside, segments: sceneSegments, stepLabel: sceneStepLabel },
  decisions: { Main: DecisionsMain, Aside: DecisionsAside, segments: decisionsSegments, stepLabel: decisionsStepLabel },
};
