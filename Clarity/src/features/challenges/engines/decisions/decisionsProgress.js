/** Avance de un desafío de decisiones para la barra del desafío. */
export const decisionsSegments = (view) => ({ total: view.steps_total, done: view.answered.length });
export const decisionsStepLabel = (view) => (view.result ? "Desafío terminado" : `Paso ${view.answered.length + 1} de ${view.steps_total}`);
