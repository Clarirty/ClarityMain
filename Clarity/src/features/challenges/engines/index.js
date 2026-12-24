import { DecisionsMain } from "./decisions/DecisionsEngine";
import { decisionsSegments, decisionsStepLabel } from "./decisions/decisionsProgress";
import { SceneMain } from "./scene/SceneEngine";
import { sceneSegments, sceneStepLabel } from "./scene/sceneProgress";

/**
 * Motores de desafío del frontend, por el mismo nombre que usa el backend (services/challenges/engines).
 * Cada uno dibuja su ejercicio (`Main`) y su avance en la barra; `phase` es el nombre corto que se ve arriba.
 */
export const CHALLENGE_ENGINES = {
  scene: { Main: SceneMain, phase: "Escena", segments: sceneSegments, stepLabel: sceneStepLabel },
  decisions: { Main: DecisionsMain, phase: "Decisiones", segments: decisionsSegments, stepLabel: decisionsStepLabel },
};
