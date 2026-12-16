import { supabase } from '../../config/supabase.js';
import { statusError } from '../../utils/httpErrors.js';
import { THRESHOLD } from '../companyReport.js';
import { createDiagnosticExamService } from '../diagnostic/diagnosticExamService.js';
import { createSupabaseDiagnosticRepository } from '../diagnostic/diagnosticRepository.js';
import { fetchAllPages } from '../../utils/fetchAllPages.js';
import { CHALLENGES, ENGINES } from './challengeCatalog.js';
import { competencyDemand, defaultLatestDiagnostics } from './challengeDemand.js';
import { challengeDay, INTENSIVE_PER_DAY, normalizeCompetency, pickChallenges, practiceNeeds, ROUTINE_PER_DAY } from './dailyChallenges.js';

/**
 * Desafíos: el contenido viene del catálogo en código; la base guarda qué está publicado y el avance de cada
 * persona.
 *
 * Reglas:
 *  - Una persona solo ve un desafío publicado EN SU VERSIÓN ACTUAL: si el código sube la versión, el desafío se
 *    oculta hasta que Developer publique la nueva (así ningún cambio llega a la gente sin aprobación).
 *  - El servidor corrige cada respuesta y el navegador nunca recibe la clave.
 *  - El primer intento terminado fija `first_score` (lo que la persona hizo sin práctica previa); los siguientes
 *    solo pueden subir `best_score`. Para empezar otro intento hay que terminar el que está en curso, así nadie
 *    puede tantear las opciones a medias y "empezar de nuevo" antes de que cuente el primero.
 *  - Todo queda en `challenge_events`: cada respuesta, cada reinicio y cada intento terminado.
 *  - Los desafíos no se eligen: se asignan al azar cada día (ver dailyChallenges.js) y quedan en
 *    `challenge_assignments`. Una persona solo puede abrir los que se le asignaron o los que ya empezó.
 */

const unwrap = ({ data, error }) => {
  if (!error) return data;
  if (error.message?.includes('CHALLENGE_CONFLICT')) throw statusError(409, 'CHALLENGE_CONFLICT', 'Tu avance en este desafío cambió en otra pestaña. Recarga la página para continuar.');
  throw error;
};

const ANSWER_ERRORS = {
  SCENE_FINISHED: 'Ya terminaste esta escena. Puedes repetirla para mejorar tu puntaje.',
  SCENE_STEP_MISMATCH: 'Tu avance en este desafío cambió en otra pestaña. Recarga la página para continuar.',
  SCENE_OPTION_INVALID: 'Elige una de las respuestas disponibles.',
  DECISIONS_FINISHED: 'Ya terminaste este desafío. Puedes repetirlo para mejorar tu puntaje.',
  DECISIONS_STEP_MISMATCH: 'Tu avance en este desafío cambió en otra pestaña. Recarga la página para continuar.',
  DECISIONS_OPTION_INVALID: 'Elige una de las opciones disponibles.',
};
const isStepMismatch = code => code.endsWith('_STEP_MISMATCH');

/** Lo común que se muestra de un desafío, sin su contenido corregible. */
/** Qué se ve en la portada de la tarjeta: un chat, una hoja de cálculo o un tablero. */
const coverOf = definition => (definition.engine === 'scene' ? 'chat' : definition[definition.engine]?.workspace?.kind || definition.engine);

const summaryOf = definition => ({
  id: definition.id, version: definition.version, engine: definition.engine, cover: coverOf(definition),
  title: definition.title, competency: definition.competency, format: definition.format,
  level: definition.level, minutes: definition.minutes, summary: definition.summary,
});

const progressSummary = row => (row ? {
  status: row.completed_at ? 'completed' : 'in_progress',
  runs: row.runs, first_score: row.first_score, best_score: row.best_score, completed_at: row.completed_at,
} : { status: 'new', runs: 0, first_score: null, best_score: null, completed_at: null });

/** Resultados del examen diagnóstico de la persona, el más reciente primero. */
let diagnosticService;
const defaultDiagnosticResults = actor => {
  diagnosticService ??= createDiagnosticExamService(createSupabaseDiagnosticRepository());
  return diagnosticService.listResults(actor.id);
};

export function createChallengeService(db = supabase, { catalog = CHALLENGES, now = Date.now, diagnosticResults = defaultDiagnosticResults, latestDiagnostics = defaultLatestDiagnostics, random } = {}) {
  async function publications() {
    const rows = unwrap(await db.from('challenge_publications').select('challenge_id,status,version,changed_at,changed_by'));
    return new Map((rows || []).map(row => [row.challenge_id, row]));
  }

  /** Desafíos que la gente puede ver: publicados y en la versión que está en el código. */
  async function visibleDefinitions() {
    const published = await publications();
    return [...catalog.values()].filter(definition => {
      const publication = published.get(definition.id);
      return publication?.status === 'published' && publication.version === definition.version;
    });
  }

  async function findVisible(id) {
    const definition = catalog.get(id);
    if (!definition) throw statusError(404, 'CHALLENGE_NOT_FOUND', 'Este desafío no existe.');
    const publication = (await publications()).get(id);
    if (publication?.status !== 'published' || publication.version !== definition.version) {
      throw statusError(404, 'CHALLENGE_NOT_FOUND', 'Este desafío ya no está disponible.');
    }
    return definition;
  }

  /** Avance de la persona: de los desafíos indicados o, sin `ids`, de todos. */
  async function progressRows(actor, ids) {
    if (ids && !ids.length) return new Map();
    let query = db.from('challenge_progress').select('challenge_id,version,state,runs,first_score,best_score,completed_at,revision,updated_at')
      .eq('user_id', actor.id).eq('company_id', actor.company_id);
    if (ids) query = query.in('challenge_id', ids);
    const rows = unwrap(await query);
    return new Map((rows || []).map(row => [row.challenge_id, row]));
  }

  async function assignmentRows(actor, { day, challengeId } = {}) {
    let query = db.from('challenge_assignments').select('day,slot,challenge_id,mode,reason,created_at')
      .eq('user_id', actor.id).eq('company_id', actor.company_id);
    if (day) query = query.eq('day', day);
    if (challengeId) query = query.eq('challenge_id', challengeId);
    return unwrap(await query) || [];
  }

  /** Lo que la persona necesita practicar. Si el diagnóstico no responde, se sigue en rutina sin prioridades. */
  async function needsOf(actor) {
    try {
      return practiceNeeds(await diagnosticResults(actor), THRESHOLD);
    } catch (cause) {
      console.error('[challenges] no se pudo leer el diagnóstico; se asigna en rutina:', cause);
      return practiceNeeds([], THRESHOLD);
    }
  }

  /**
   * Los desafíos de hoy. Si faltan (primer ingreso del día, o pasó a intensivo), se eligen al azar y se guardan.
   * Dos peticiones a la vez no duplican puestos: cada desafío ocupa un `slot` del día y el primero que lo guarda gana.
   */
  async function ensureToday(actor, visible, progress) {
    const day = challengeDay(now());
    const needs = await needsOf(actor);
    const perDay = needs.intensive ? INTENSIVE_PER_DAY : ROUTINE_PER_DAY;
    const everAssigned = await assignmentRows(actor);
    let assigned = everAssigned.filter(row => row.day === day);
    const visibleIds = new Set(visible.map(definition => definition.id));
    // Un puesto de hoy con un desafío que ya había completado antes de hoy, y que hoy no tocó, no cuenta (lo dejaba
    // el reparto anterior, que rellenaba con repasos): no se muestra y su lugar se llena con uno nuevo si hay. Si hoy
    // lo repitió, se queda. La fila queda como registro.
    const completedBefore = id => {
      const row = progress.get(id);
      const before = stamp => Boolean(stamp) && challengeDay(Date.parse(stamp)) < day;
      return before(row?.completed_at) && before(row?.updated_at);
    };
    const valid = row => visibleIds.has(row.challenge_id) && !completedBefore(row.challenge_id);
    const missing = perDay - new Set(assigned.filter(valid).map(row => row.challenge_id)).size;
    if (missing > 0) {
      const weak = new Set(needs.weakCompetencies.map(normalizeCompetency));
      const picks = pickChallenges({
        candidates: visible, weakCompetencies: needs.weakCompetencies,
        completedIds: [...progress.values()].filter(row => row.completed_at).map(row => row.challenge_id),
        seenIds: [...everAssigned.map(row => row.challenge_id), ...progress.keys()],
        excludeIds: assigned.map(row => row.challenge_id), count: missing, ...(random ? { random } : {}),
      });
      const firstSlot = assigned.reduce((max, row) => Math.max(max, row.slot), -1) + 1;
      const rows = picks.map((definition, index) => ({
        user_id: actor.id, company_id: actor.company_id, day, slot: firstSlot + index, challenge_id: definition.id,
        mode: needs.intensive ? 'intensive' : 'routine',
        reason: {
          failed_exams: needs.failedExams, latest_score: needs.latestScore,
          practice_competency: weak.has(normalizeCompetency(definition.competency)),
        },
      })).filter(row => row.slot <= 9);
      if (rows.length) {
        unwrap(await db.from('challenge_assignments').upsert(rows, { onConflict: 'user_id,company_id,day,slot', ignoreDuplicates: true }));
        assigned = await assignmentRows(actor, { day });
      }
    }
    const todayIds = [...new Set([...assigned].sort((a, b) => a.slot - b.slot).filter(valid).map(row => row.challenge_id))];
    return { day, needs, perDay, todayIds, everAssigned: new Set([...everAssigned, ...assigned].map(row => row.challenge_id)) };
  }

  /** Terminó un intento hoy: el intento está cerrado y se guardó hoy. */
  const doneOn = (definition, row, day) => Boolean(row) && row.version === definition.version
    && ENGINES[definition.engine].finished(definition, currentState(definition, row))
    && Boolean(row.updated_at) && challengeDay(Date.parse(row.updated_at)) === day;

  /** Solo se abren desafíos asignados a la persona (cualquier día) o que ya empezó. */
  async function ensureAllowed(actor, id, row) {
    if (row) return;
    if ((await assignmentRows(actor, { challengeId: id })).length) return;
    throw statusError(403, 'CHALLENGE_NOT_ASSIGNED', 'Este desafío todavía no te ha tocado. Revisa tus desafíos del día.');
  }

  /** El estado del intento en curso; si el contenido cambió de versión, el intento a medias vuelve a empezar. */
  const currentState = (definition, row) => {
    const engine = ENGINES[definition.engine];
    if (!row || row.version !== definition.version) return engine.initialState();
    return row.state && typeof row.state === 'object' ? row.state : engine.initialState();
  };

  const detail = (definition, row) => ({
    ...summaryOf(definition),
    intro: definition.intro, tasks: definition.tasks, evaluates: definition.evaluates,
    progress: progressSummary(row),
    view: ENGINES[definition.engine].view(definition, currentState(definition, row)),
  });

  /** Los desafíos de hoy (asignados al azar) y los de días anteriores que la persona tiene o ya hizo. */
  async function list(actor) {
    const visible = await visibleDefinitions();
    const progress = await progressRows(actor);
    const { day, needs, perDay, todayIds, everAssigned } = await ensureToday(actor, visible, progress);
    const byId = new Map(visible.map(definition => [definition.id, definition]));
    const card = id => {
      const definition = byId.get(id);
      const row = progress.get(id);
      return { ...summaryOf(definition), progress: progressSummary(row), done_today: doneOn(definition, row, day) };
    };
    const lastActivity = id => Date.parse(progress.get(id)?.updated_at || 0) || 0;
    const history = [...byId.keys()]
      .filter(id => !todayIds.includes(id) && (everAssigned.has(id) || progress.has(id)))
      .sort((a, b) => lastActivity(b) - lastActivity(a));
    return {
      learner: { user_id: actor.id, company_id: actor.company_id },
      today: {
        day, mode: needs.intensive ? 'intensive' : 'routine', per_day: perDay,
        failed_exams: needs.failedExams, latest_score: needs.latestScore, threshold: THRESHOLD,
        practice_competencies: needs.weakCompetencies,
        challenges: todayIds.map(card),
      },
      history: history.map(card),
    };
  }

  async function read(actor, id) {
    const definition = await findVisible(id);
    const row = (await progressRows(actor, [id])).get(id);
    await ensureAllowed(actor, id, row);
    return { learner: { user_id: actor.id, company_id: actor.company_id }, challenge: detail(definition, row) };
  }

  async function save(actor, definition, row, next, events) {
    const saved = unwrap(await db.rpc('save_challenge_progress', {
      p_user_id: actor.id, p_company_id: actor.company_id, p_challenge_id: definition.id,
      p_expected_revision: row?.revision ?? 0,
      p_progress: { version: definition.version, ...next },
      p_events: events,
    }));
    return { learner: { user_id: actor.id, company_id: actor.company_id }, challenge: detail(definition, saved) };
  }

  const carried = row => ({
    runs: row?.runs ?? 0, first_score: row?.first_score ?? null, best_score: row?.best_score ?? null, completed_at: row?.completed_at ?? null,
  });

  /** Corrige una respuesta. Si con ella termina el intento, suma el intento y actualiza los puntajes. */
  async function answer(actor, id, input) {
    const definition = await findVisible(id);
    const engine = ENGINES[definition.engine];
    const row = (await progressRows(actor, [id])).get(id);
    await ensureAllowed(actor, id, row);
    const state = currentState(definition, row);
    const outcome = engine.answer(definition, state, input);
    if (outcome.error) throw statusError(isStepMismatch(outcome.error) ? 409 : 400, outcome.error, ANSWER_ERRORS[outcome.error] || 'No pudimos registrar tu respuesta.');

    const nextState = outcome.state;
    const next = { ...carried(row), state: nextState };
    const events = [{ kind: 'answer', payload: engine.describeAnswer(definition, state, input) }];
    if (engine.finished(definition, nextState)) {
      const score = engine.score(definition, nextState);
      next.runs += 1;
      next.first_score ??= score;
      next.best_score = Math.max(next.best_score ?? 0, score);
      next.completed_at ??= new Date(now()).toISOString();
      events.push({ kind: 'complete', payload: { run: next.runs, score } });
    }
    return save(actor, definition, row, next, events);
  }

  /** Empieza otro intento. Solo cuando el que está en curso ya terminó (o el contenido cambió de versión). */
  async function restart(actor, id) {
    const definition = await findVisible(id);
    const engine = ENGINES[definition.engine];
    const row = (await progressRows(actor, [id])).get(id);
    await ensureAllowed(actor, id, row);
    const state = currentState(definition, row);
    if (!engine.finished(definition, state)) throw statusError(409, 'CHALLENGE_IN_PROGRESS', 'Termina el intento que tienes en curso antes de empezar otro.');
    return save(actor, definition, row, { ...carried(row), state: engine.initialState() }, [{ kind: 'restart', payload: { after_run: row?.runs ?? 0 } }]);
  }

  // ─── Developer ──────────────────────────────────────────────

  /**
   * Todo el catálogo con su publicación y cuánta gente lo empezó y lo completó, más qué competencias piden desafíos
   * (`demand`). `needed` en un desafío: cuántas personas necesitan su competencia mientras aún no se ve (sin publicar
   * o con una versión nueva sin publicar; los retirados no cuentan, se retiraron a propósito).
   */
  async function manageList() {
    const definitions = [...catalog.values()];
    // Todo a la vez: son consultas independientes y en fila tardaban varios segundos.
    const [published, stats, diagnostics, coverageNow] = await Promise.all([
      publications(), Promise.all(definitions.map(definition => countsOf(definition.id))), readLatestDiagnostics(), coverage(),
    ]);
    const challenges = definitions.map((definition, index) => {
      const publication = published.get(definition.id) || null;
      return {
        ...summaryOf(definition),
        publication: publication ? { status: publication.status, version: publication.version, changed_at: publication.changed_at } : null,
        visible: publication?.status === 'published' && publication.version === definition.version,
        stats: stats[index],
      };
    });
    const demand = diagnostics ? competencyDemand(challenges, diagnostics) : null;
    const people = new Map((demand?.competencies || []).map(item => [normalizeCompetency(item.competency), item.people]));
    for (const challenge of challenges) {
      const pending = !challenge.visible && challenge.publication?.status !== 'retired';
      challenge.needed = pending ? people.get(normalizeCompetency(challenge.competency)) || 0 : 0;
    }
    return { challenges, coverage: coverageNow, demand };
  }

  /** Diagnósticos para la demanda; si no responden, `null` (la lista de desafíos se muestra igual). */
  async function readLatestDiagnostics() {
    try {
      return await latestDiagnostics();
    } catch (cause) {
      console.error('[challenges] no se pudo calcular qué competencias piden desafíos:', cause);
      return null;
    }
  }

  // Solo cuenta filas (head): el catálogo es corto, así que son dos consultas pequeñas por desafío.
  async function countsOf(id) {
    const started = await db.from('challenge_progress').select('challenge_id', { count: 'exact', head: true }).eq('challenge_id', id);
    unwrap(started);
    const completed = await db.from('challenge_progress').select('challenge_id', { count: 'exact', head: true }).eq('challenge_id', id).not('completed_at', 'is', null);
    unwrap(completed);
    return { started: started.count ?? 0, completed: completed.count ?? 0 };
  }

  /**
   * ¿Alcanzan los desafíos publicados? Cuántos hay y cuántas personas recibieron hoy menos de los que les tocan
   * (por ejemplo, 1 de 3 en modo intensivo porque solo hay uno publicado). Solo cuenta a quienes abrieron Desafíos
   * hoy, que es cuando se asignan; el modo de cada persona es el de su última asignación del día.
   */
  async function coverage() {
    const day = challengeDay(now());
    const visibleIds = new Set((await visibleDefinitions()).map(definition => definition.id));
    const rows = await fetchAllPages(() => db.from('challenge_assignments').select('user_id,company_id,slot,challenge_id,mode')
      .eq('day', day).order('user_id').order('company_id').order('slot'));
    const people = new Map();
    for (const row of rows) {
      const key = `${row.user_id}:${row.company_id}`;
      const person = people.get(key) || { slot: -1, intensive: false, ids: new Set() };
      if (row.slot > person.slot) { person.slot = row.slot; person.intensive = row.mode === 'intensive'; }
      if (visibleIds.has(row.challenge_id)) person.ids.add(row.challenge_id);
      people.set(key, person);
    }
    let short = 0;
    let intensive = 0;
    for (const person of people.values()) {
      if (person.intensive) intensive += 1;
      if (person.ids.size < (person.intensive ? INTENSIVE_PER_DAY : ROUTINE_PER_DAY)) short += 1;
    }
    return {
      day, published: visibleIds.size, unpublished: catalog.size - visibleIds.size,
      per_day: { routine: ROUTINE_PER_DAY, intensive: INTENSIVE_PER_DAY },
      today: { people: people.size, intensive, short },
    };
  }

  /** Publica la versión actual del código o retira el desafío. Queda en el historial con quién lo hizo. */
  async function setPublication(actor, id, status) {
    const definition = catalog.get(id);
    if (!definition) throw statusError(404, 'CHALLENGE_NOT_FOUND', 'Este desafío no existe.');
    unwrap(await db.rpc('set_challenge_publication', { p_challenge_id: id, p_status: status, p_version: definition.version, p_changed_by: actor.id }));
    return manageList();
  }

  /** Vista previa para Developer: corrige la secuencia de respuestas que manda, sin guardar nada. */
  function preview(id, answers) {
    const definition = catalog.get(id);
    if (!definition) throw statusError(404, 'CHALLENGE_NOT_FOUND', 'Este desafío no existe.');
    const engine = ENGINES[definition.engine];
    let state = engine.initialState();
    for (const input of answers) {
      const outcome = engine.answer(definition, state, input);
      if (outcome.error) throw statusError(400, outcome.error, ANSWER_ERRORS[outcome.error] || 'Respuesta inválida.');
      state = outcome.state;
    }
    return { challenge: { ...detail(definition, null), view: engine.view(definition, state) } };
  }

  return { list, read, answer, restart, manageList, coverage, setPublication, preview };
}
