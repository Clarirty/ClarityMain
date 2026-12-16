/** Avance de una escena para la barra del desafío. */
export const sceneSegments = (view) => ({ total: view.steps_total, done: view.transcript.length });
export const sceneStepLabel = (view) => (view.result ? "Escena terminada" : `Escena ${view.transcript.length + 1} de ${view.steps_total}`);
