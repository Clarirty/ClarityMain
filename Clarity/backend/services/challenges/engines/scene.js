/**
 * Motor "Escena": una conversación en la que la persona elige qué responder en cada paso. Cada opción tiene un
 * estilo (por ejemplo asertivo, pasivo o agresivo), la reacción del personaje y el comentario del coach.
 *
 * El navegador solo recibe lo que ya se reveló: los pasos que la persona respondió (con su reacción y su
 * comentario) y las opciones del paso actual, sin su estilo. El puntaje de un intento es el porcentaje de
 * respuestas con el estilo que se busca (`target`).
 */

const TONES = new Set(['ok', 'warn', 'err']);
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

/** Errores de la definición de una escena; vacío si está bien. */
export function validateScene(scene) {
  const errors = [];
  if (!scene || typeof scene !== 'object') return ['Falta la escena.'];
  if (!text(scene.channel, 80)) errors.push('La escena necesita el nombre del canal (channel).');
  if (!text(scene.participants, 120)) errors.push('La escena necesita los participantes (participants).');
  const styles = scene.styles && typeof scene.styles === 'object' ? scene.styles : {};
  const styleIds = Object.keys(styles);
  if (styleIds.length < 2) errors.push('La escena necesita al menos dos estilos.');
  for (const id of styleIds) {
    const style = styles[id];
    if (!text(style?.label, 40) || !TONES.has(style?.tone) || !text(style?.coach, 400) || !text(style?.verdict, 400)) {
      errors.push(`El estilo "${id}" necesita label, tone (ok, warn o err), coach y verdict.`);
    }
  }
  if (!styles[scene.target]) errors.push('El estilo que se busca (target) debe ser uno de los estilos.');
  if (!text(scene.mixed?.label, 40) || !text(scene.mixed?.verdict, 400)) errors.push('La escena necesita el resultado mixto (mixed.label y mixed.verdict).');
  const steps = Array.isArray(scene.steps) ? scene.steps : [];
  if (steps.length < 1 || steps.length > 12) errors.push('La escena necesita entre 1 y 12 pasos.');
  steps.forEach((step, index) => {
    const label = `Paso ${index + 1}`;
    if (!text(step?.who, 80) || !text(step?.message, 600)) errors.push(`${label}: necesita quién habla (who) y su mensaje (message).`);
    const options = Array.isArray(step?.options) ? step.options : [];
    if (options.length < 2 || options.length > 5) errors.push(`${label}: necesita entre 2 y 5 opciones.`);
    const ids = new Set();
    options.forEach((option, optionIndex) => {
      if (!/^[a-z0-9]{1,12}$/.test(option?.id || '') || ids.has(option.id)) errors.push(`${label}, opción ${optionIndex + 1}: id vacío, inválido o repetido.`);
      ids.add(option?.id);
      if (!styles[option?.style]) errors.push(`${label}, opción ${optionIndex + 1}: el estilo "${option?.style}" no existe.`);
      if (!text(option?.text, 600) || !text(option?.reply, 600)) errors.push(`${label}, opción ${optionIndex + 1}: necesita el texto y la reacción (reply).`);
    });
    if (!options.some(option => option?.style === scene.target)) errors.push(`${label}: ninguna opción tiene el estilo que se busca.`);
  });
  return errors;
}

/** Valida y normaliza una respuesta: el paso que toca y una opción que exista. Devuelve la lista nueva de elecciones. */
export function answerScene(scene, picks, { step, option }) {
  if (picks.length >= scene.steps.length) return { error: 'SCENE_FINISHED' };
  if (step !== picks.length) return { error: 'SCENE_STEP_MISMATCH' };
  if (!scene.steps[step].options.some(item => item.id === option)) return { error: 'SCENE_OPTION_INVALID' };
  return { picks: [...picks, option] };
}

const pickedOption = (scene, picks, index) => scene.steps[index].options.find(option => option.id === picks[index]);

/** Puntaje (0–100) de un intento terminado: porcentaje de respuestas con el estilo que se busca. */
export function scoreScene(scene, picks) {
  const hits = picks.filter((_, index) => pickedOption(scene, picks, index)?.style === scene.target).length;
  return Math.round((hits / scene.steps.length) * 100);
}

export const sceneFinished = (scene, picks) => picks.length === scene.steps.length;

/** Lo que ve la persona: lo ya respondido con su reacción, el paso actual sin estilos y, al terminar, el resultado. */
export function sceneView(scene, picks) {
  const transcript = picks.map((_, index) => {
    const step = scene.steps[index];
    const option = pickedOption(scene, picks, index);
    const style = scene.styles[option.style];
    return {
      step: index, who: step.who, message: step.message,
      answer: option.text, reply: option.reply,
      coach: { tone: style.tone, label: style.label, text: style.coach },
    };
  });
  const finished = sceneFinished(scene, picks);
  const current = finished ? null : {
    step: picks.length, who: scene.steps[picks.length].who, message: scene.steps[picks.length].message,
    options: scene.steps[picks.length].options.map(option => ({ id: option.id, text: option.text })),
  };
  return {
    channel: scene.channel, participants: scene.participants, note: scene.note || null,
    steps_total: scene.steps.length, target_label: scene.styles[scene.target].label,
    target_count: transcript.filter((_, index) => pickedOption(scene, picks, index).style === scene.target).length,
    transcript, current, result: finished ? sceneResult(scene, picks) : null,
  };
}

/** Estilo predominante (más de la mitad de las respuestas) o "mixto", con el conteo de cada estilo. */
function sceneResult(scene, picks) {
  const counts = Object.keys(scene.styles).map(id => ({
    style: id, label: scene.styles[id].label, tone: scene.styles[id].tone,
    count: picks.filter((_, index) => pickedOption(scene, picks, index).style === id).length,
  }));
  const main = counts.find(item => item.count > scene.steps.length / 2);
  const verdict = main ? { label: scene.styles[main.style].label, text: scene.styles[main.style].verdict } : { label: scene.mixed.label, text: scene.mixed.verdict };
  return { verdict, counts, score: scoreScene(scene, picks) };
}

export const sceneEngine = {
  id: 'scene',
  validate: definition => validateScene(definition.scene),
  initialState: () => ({ picks: [] }),
  view: (definition, state) => sceneView(definition.scene, state.picks || []),
  answer: (definition, state, input) => {
    const outcome = answerScene(definition.scene, state.picks || [], input);
    return outcome.error ? outcome : { state: { picks: outcome.picks } };
  },
  finished: (definition, state) => sceneFinished(definition.scene, state.picks || []),
  score: (definition, state) => scoreScene(definition.scene, state.picks || []),
  describeAnswer: (definition, state, input) => {
    const option = definition.scene.steps[input.step].options.find(item => item.id === input.option);
    return { step: input.step, option: input.option, style: option.style };
  },
};
