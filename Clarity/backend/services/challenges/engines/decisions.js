/**
 * Motor "Decisiones": la persona trabaja sobre un espacio de trabajo simulado (una hoja de cálculo o un tablero
 * de tareas) y en cada paso elige qué hacer. Cada opción tiene una calidad (la mejor, aceptable o un error), un
 * comentario y un cambio sobre el espacio de trabajo (`patch`): así la persona ve el efecto de su decisión.
 *
 * El navegador solo recibe lo ya revelado: los pasos respondidos (con su comentario, y la mejor opción si no la
 * eligió) y las opciones del paso actual sin su calidad. El espacio de trabajo se arma con los cambios de lo que la
 * persona eligió, nunca con los de las otras opciones.
 *
 * Puntaje: la mejor opción vale 1, la aceptable 0,5 y el error 0; se lleva a 0–100.
 */

export const GRADES = {
  best: { label: 'La mejor decisión', tone: 'ok', points: 1 },
  ok: { label: 'Aceptable', tone: 'warn', points: 0.5 },
  bad: { label: 'Por mejorar', tone: 'err', points: 0 },
};

const OPTION_ID = /^[a-z0-9]{1,12}$/;
const CELL = /^[A-H]([1-9]|[1-3][0-9]|40)$/;
const ITEM_ID = /^[a-z0-9-]{1,24}$/;
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const optionalText = (value, max) => value === undefined || (typeof value === 'string' && value.length <= max);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// ─── Celdas de la hoja ──────────────────────────────────────

/** Una celda puede ser texto o { value, formula }. */
const cellOf = value => (object(value) ? { value: String(value.value ?? ''), formula: value.formula || null } : { value: String(value ?? ''), formula: null });

const columnIndex = ref => ref.charCodeAt(0) - 65;
const rowIndex = ref => Number(ref.slice(1)) - 1;

function validateCell(cell, label, errors) {
  if (typeof cell === 'string') {
    if (cell.length > 80) errors.push(`${label}: el texto de la celda es muy largo.`);
    return;
  }
  if (!object(cell) || typeof cell.value !== 'string' || cell.value.length > 80 || !optionalText(cell.formula, 160)) {
    errors.push(`${label}: la celda debe ser texto o { value, formula }.`);
  }
}

function validateSheet(sheet, errors) {
  if (!text(sheet.file, 80)) errors.push('La hoja necesita el nombre del archivo (file).');
  const header = Array.isArray(sheet.header) ? sheet.header : [];
  if (header.length < 1 || header.length > 8 || !header.every(item => text(item, 40))) errors.push('La hoja necesita entre 1 y 8 encabezados (header).');
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  if (rows.length < 1 || rows.length > 30) errors.push('La hoja necesita entre 1 y 30 filas (rows).');
  rows.forEach((row, index) => {
    if (!Array.isArray(row) || row.length !== header.length) errors.push(`Fila ${index + 2}: debe tener ${header.length} celdas.`);
    else row.forEach((cell, column) => validateCell(cell, `Celda ${String.fromCharCode(65 + column)}${index + 2}`, errors));
  });
}

function validateSheetPatch(sheet, patch, label, errors) {
  const width = sheet.header?.length || 0;
  const height = (sheet.rows?.length || 0) + 1;
  const inside = ref => CELL.test(ref) && columnIndex(ref) < width && rowIndex(ref) >= 1 && rowIndex(ref) < height;
  if (patch.cells !== undefined) {
    if (!object(patch.cells)) errors.push(`${label}: cells debe ser un objeto { "E2": … }.`);
    else for (const [ref, cell] of Object.entries(patch.cells)) {
      if (!inside(ref)) errors.push(`${label}: la celda ${ref} no está en la hoja (la fila 1 son los encabezados).`);
      validateCell(cell, `${label}, ${ref}`, errors);
    }
  }
  if (patch.select !== undefined && !inside(patch.select)) errors.push(`${label}: select debe ser una celda de la hoja.`);
}

// ─── Tablero ────────────────────────────────────────────────

function validateCard(card, columns, label, errors) {
  if (!object(card) || !ITEM_ID.test(card.id || '') || !text(card.title, 100) || !columns.has(card.column)) {
    errors.push(`${label}: la tarjeta necesita id, title y una columna (column) que exista.`);
    return;
  }
  if (!optionalText(card.tag, 30) || !optionalText(card.owner, 30) || !optionalText(card.flag, 60)) errors.push(`${label}: tag, owner o flag inválidos.`);
  if (card.points !== undefined && (!Number.isInteger(card.points) || card.points < 0 || card.points > 40)) errors.push(`${label}: points debe ser un entero de 0 a 40.`);
}

function validateBoard(board, errors) {
  if (!text(board.file, 80)) errors.push('El tablero necesita su nombre (file).');
  const columns = Array.isArray(board.columns) ? board.columns : [];
  if (columns.length < 2 || columns.length > 5) errors.push('El tablero necesita entre 2 y 5 columnas.');
  const ids = new Set();
  columns.forEach((column, index) => {
    if (!ITEM_ID.test(column?.id || '') || ids.has(column.id) || !text(column?.title, 40)) errors.push(`Columna ${index + 1}: necesita id único y title.`);
    if (column?.limit !== undefined && (!Number.isInteger(column.limit) || column.limit < 1 || column.limit > 20)) errors.push(`Columna ${index + 1}: limit debe ser un entero de 1 a 20.`);
    ids.add(column?.id);
  });
  const cards = Array.isArray(board.cards) ? board.cards : [];
  if (cards.length < 1 || cards.length > 24) errors.push('El tablero necesita entre 1 y 24 tarjetas.');
  const cardIds = new Set();
  cards.forEach((card, index) => {
    validateCard(card, ids, `Tarjeta ${index + 1}`, errors);
    if (cardIds.has(card?.id)) errors.push(`Tarjeta ${index + 1}: id repetido.`);
    cardIds.add(card?.id);
  });
}

function validateBoardPatch(board, patch, label, errors) {
  const columns = new Set((board.columns || []).map(column => column.id));
  const cards = new Set((board.cards || []).map(card => card.id));
  for (const card of patch.add || []) {
    validateCard(card, columns, `${label}, tarjeta nueva`, errors);
    cards.add(card?.id);
  }
  for (const move of patch.move || []) {
    if (!cards.has(move?.card) || !columns.has(move?.column)) errors.push(`${label}: move necesita una tarjeta y una columna que existan.`);
  }
  for (const update of patch.update || []) {
    if (!cards.has(update?.card)) errors.push(`${label}: update necesita una tarjeta que exista.`);
    if (!optionalText(update?.title, 100) || !optionalText(update?.tag, 30) || !optionalText(update?.owner, 30) || !optionalText(update?.flag, 60)) errors.push(`${label}: update con campos inválidos.`);
    if (update?.points !== undefined && (!Number.isInteger(update.points) || update.points < 0 || update.points > 40)) errors.push(`${label}: points debe ser un entero de 0 a 40.`);
  }
  for (const id of patch.remove || []) if (!cards.has(id)) errors.push(`${label}: remove necesita una tarjeta que exista.`);
  for (const id of patch.highlight || []) if (!cards.has(id)) errors.push(`${label}: highlight necesita una tarjeta que exista.`);
  for (const key of ['add', 'move', 'update', 'remove', 'highlight']) {
    if (patch[key] !== undefined && !Array.isArray(patch[key])) errors.push(`${label}: ${key} debe ser una lista.`);
  }
}

const WORKSPACES = {
  sheet: { validate: validateSheet, validatePatch: validateSheetPatch },
  board: { validate: validateBoard, validatePatch: validateBoardPatch },
};

/** Errores de la definición; vacío si está bien. */
export function validateDecisions(decisions) {
  const errors = [];
  if (!object(decisions)) return ['Faltan las decisiones (decisions).'];
  const workspace = decisions.workspace;
  const kind = WORKSPACES[workspace?.kind];
  if (!kind) return ['El espacio de trabajo (workspace.kind) debe ser "sheet" o "board".'];
  kind.validate(workspace, errors);
  if (!optionalText(decisions.note, 300)) errors.push('La nota (note) es muy larga.');
  for (const level of ['high', 'mid', 'low']) {
    if (!text(decisions.outcomes?.[level]?.label, 40) || !text(decisions.outcomes?.[level]?.text, 400)) errors.push(`Falta el resultado "${level}" (label y text).`);
  }
  const steps = Array.isArray(decisions.steps) ? decisions.steps : [];
  if (steps.length < 1 || steps.length > 8) errors.push('Se necesitan entre 1 y 8 pasos.');
  steps.forEach((step, index) => {
    const label = `Paso ${index + 1}`;
    if (!text(step?.title, 80) || !text(step?.prompt, 500)) errors.push(`${label}: necesita title y prompt.`);
    if (step?.focus !== undefined) {
      if (workspace.kind === 'sheet') validateSheetPatch(workspace, { select: step.focus }, `${label} (focus)`, errors);
      else validateBoardPatch(workspace, { highlight: step.focus }, `${label} (focus)`, errors);
    }
    const options = Array.isArray(step?.options) ? step.options : [];
    if (options.length < 2 || options.length > 5) errors.push(`${label}: necesita entre 2 y 5 opciones.`);
    const ids = new Set();
    options.forEach((option, optionIndex) => {
      const optionLabel = `${label}, opción ${optionIndex + 1}`;
      if (!OPTION_ID.test(option?.id || '') || ids.has(option.id)) errors.push(`${optionLabel}: id vacío, inválido o repetido.`);
      ids.add(option?.id);
      if (!GRADES[option?.grade]) errors.push(`${optionLabel}: grade debe ser best, ok o bad.`);
      if (!text(option?.text, 300) || !text(option?.feedback, 500)) errors.push(`${optionLabel}: necesita text y feedback.`);
      if (option?.patch !== undefined) {
        if (!object(option.patch)) errors.push(`${optionLabel}: patch debe ser un objeto.`);
        else kind.validatePatch(workspace, option.patch, optionLabel, errors);
      }
    });
    if (options.filter(option => option?.grade === 'best').length !== 1) errors.push(`${label}: debe haber exactamente una opción "best".`);
  });
  return errors;
}

// ─── Corrección ─────────────────────────────────────────────

export function answerDecisions(decisions, picks, { step, option }) {
  if (picks.length >= decisions.steps.length) return { error: 'DECISIONS_FINISHED' };
  if (step !== picks.length) return { error: 'DECISIONS_STEP_MISMATCH' };
  if (!decisions.steps[step].options.some(item => item.id === option)) return { error: 'DECISIONS_OPTION_INVALID' };
  return { picks: [...picks, option] };
}

const pickedOption = (decisions, picks, index) => decisions.steps[index].options.find(option => option.id === picks[index]);
const earnedPoints = (decisions, picks) => picks.reduce((sum, _, index) => sum + GRADES[pickedOption(decisions, picks, index).grade].points, 0);

export function scoreDecisions(decisions, picks) {
  return Math.round((earnedPoints(decisions, picks) / decisions.steps.length) * 100);
}

export const decisionsFinished = (decisions, picks) => picks.length === decisions.steps.length;

// ─── Espacio de trabajo con los cambios elegidos ────────────

function applySheet(sheet, patches) {
  const grid = [sheet.header.map(cellOf), ...sheet.rows.map(row => row.map(cellOf))];
  for (const patch of patches) {
    for (const [ref, cell] of Object.entries(patch.cells || {})) grid[rowIndex(ref)][columnIndex(ref)] = cellOf(cell);
  }
  return { kind: 'sheet', file: sheet.file, header: grid[0].map(cell => cell.value), rows: grid.slice(1) };
}

function applyBoard(board, patches) {
  let cards = board.cards.map(card => ({ ...card }));
  for (const patch of patches) {
    cards.push(...(patch.add || []).map(card => ({ ...card })));
    for (const move of patch.move || []) cards = cards.map(card => (card.id === move.card ? { ...card, column: move.column } : card));
    for (const update of patch.update || []) {
      const { card: id, ...fields } = update;
      cards = cards.map(card => (card.id === id ? { ...card, ...fields } : card));
    }
    const removed = new Set(patch.remove || []);
    cards = cards.filter(card => !removed.has(card.id));
  }
  return {
    kind: 'board', file: board.file,
    columns: board.columns.map(column => ({ id: column.id, title: column.title, limit: column.limit ?? null })),
    cards: cards.map(card => ({
      id: card.id, title: card.title, column: card.column, tag: card.tag || null, owner: card.owner || null,
      points: card.points ?? null, flag: card.flag || null,
    })),
  };
}

/** Lo que se marca en el espacio de trabajo: la celda o las tarjetas que cambió una decisión (o que mira un paso). */
const marksOf = (kind, patch) => (kind === 'sheet' ? (patch?.select ? [patch.select] : []) : (patch?.highlight || []));

/** Lo que ve la persona. */
export function decisionsView(decisions, picks) {
  const { workspace } = decisions;
  const answered = picks.map((_, index) => {
    const step = decisions.steps[index];
    const option = pickedOption(decisions, picks, index);
    const grade = GRADES[option.grade];
    const best = step.options.find(item => item.grade === 'best');
    return {
      step: index, title: step.title, prompt: step.prompt,
      choice: option.text, grade: option.grade, tone: grade.tone, label: grade.label, feedback: option.feedback,
      best: option.grade === 'best' ? null : best.text,
      marks: marksOf(workspace.kind, option.patch),
    };
  });
  const finished = decisionsFinished(decisions, picks);
  const nextStep = finished ? null : decisions.steps[picks.length];
  // El espacio de trabajo muestra el efecto de la última decisión tal como la tomó la persona. Las anteriores ya
  // se corrigieron (se usa la mejor opción) para que el ejercicio siga coherente; `corrected_workspace` es cómo
  // queda la última corregida, para seguir después de leer el comentario.
  const bestPatch = index => decisions.steps[index].options.find(option => option.grade === 'best').patch || {};
  const last = picks.length - 1;
  const patches = picks.map((_, index) => (index === last ? pickedOption(decisions, picks, index).patch || {} : bestPatch(index)));
  const apply = workspace.kind === 'sheet' ? applySheet : applyBoard;
  const lastWasBest = last < 0 || pickedOption(decisions, picks, last).grade === 'best';
  return {
    workspace: apply(workspace, patches),
    corrected_workspace: lastWasBest ? null : apply(workspace, picks.map((_, index) => bestPatch(index))),
    note: decisions.note || null,
    steps_total: decisions.steps.length,
    best_count: answered.filter(item => item.grade === 'best').length,
    answered,
    current: nextStep ? {
      step: picks.length, title: nextStep.title, prompt: nextStep.prompt,
      marks: nextStep.focus === undefined ? [] : marksOf(workspace.kind, workspace.kind === 'sheet' ? { select: nextStep.focus } : { highlight: nextStep.focus }),
      options: nextStep.options.map(option => ({ id: option.id, text: option.text })),
    } : null,
    result: finished ? decisionsResult(decisions, picks) : null,
  };
}

function decisionsResult(decisions, picks) {
  const score = scoreDecisions(decisions, picks);
  const level = score >= 80 ? 'high' : score >= 50 ? 'mid' : 'low';
  const tally = Object.entries(GRADES).map(([grade, info]) => ({
    grade, label: info.label, tone: info.tone,
    count: picks.filter((_, index) => pickedOption(decisions, picks, index).grade === grade).length,
  }));
  return { score, outcome: { label: decisions.outcomes[level].label, text: decisions.outcomes[level].text }, tally };
}

export const decisionsEngine = {
  id: 'decisions',
  validate: definition => validateDecisions(definition.decisions),
  initialState: () => ({ picks: [] }),
  view: (definition, state) => decisionsView(definition.decisions, state.picks || []),
  answer: (definition, state, input) => {
    const outcome = answerDecisions(definition.decisions, state.picks || [], input);
    return outcome.error ? outcome : { state: { picks: outcome.picks } };
  },
  finished: (definition, state) => decisionsFinished(definition.decisions, state.picks || []),
  score: (definition, state) => scoreDecisions(definition.decisions, state.picks || []),
  describeAnswer: (definition, state, input) => {
    const option = definition.decisions.steps[input.step].options.find(item => item.id === input.option);
    return { step: input.step, option: input.option, grade: option.grade };
  },
};
