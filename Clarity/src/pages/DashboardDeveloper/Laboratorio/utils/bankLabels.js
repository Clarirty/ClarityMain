import { plural } from "@/lib/plural";

/**
 * Textos y reglas puras de la pestaña "Por cargo": cómo se llama cada estado, qué se puede hacer en cada fila y cómo se
 * cuenta en español lo que pasó. Todo lo que viene del servidor son ids, contadores y códigos; aquí se vuelven frases.
 */
export const POSITION_STATE = {
  none: { label: "Sin banco", variant: "neutral" },
  generating: { label: "Generando", variant: "info" },
  ready: { label: "Listo", variant: "success" },
  failed: { label: "Falló", variant: "danger" },
};

export const BANK_STATUS = {
  generating: { label: "Generando", variant: "info" },
  ready: { label: "Listo", variant: "success" },
  failed: { label: "Falló", variant: "danger" },
  retired: { label: "Retirado", variant: "neutral" },
};

export const JOB_STATUS = {
  queued: { label: "En cola", variant: "neutral" },
  running: { label: "Generando", variant: "info" },
  waiting_quota: { label: "Esperando cuota", variant: "warning" },
  retrying: { label: "Reintentando", variant: "warning" },
  succeeded: { label: "Listo", variant: "success" },
  failed: { label: "Falló", variant: "danger" },
  cancelled: { label: "Cancelado", variant: "neutral" },
  held: { label: "En pausa", variant: "neutral" },
};

export const JOB_ERROR = {
  max_attempts: "Se agotaron los intentos",
  generation_failed: "Gemini no devolvió preguntas válidas",
  dependency_failed: "La variante anterior falló",
  bank_retired: "El banco fue retirado",
  no_skills: "El cargo no tiene competencias",
  unexpected: "Error inesperado",
  unsupported_kind: "Tipo de trabajo no soportado",
};

export const CONTEXT_REASON = {
  no_context: "La empresa aún no respondió su cuestionario.",
  insufficient: "La información de la empresa es muy escasa.",
};

export const ORIGIN = { bulk_button: "Botón «Generar exámenes base»", new_position: "Cargo nuevo", retry: "Regeneración" };
export const CONTEXT_SOURCE = { profile: "Perfil de la empresa", answers: "Respuestas del cuestionario" };
/** Cómo se personalizó el banco: con lo que respondió la empresa, o solo con el cargo (la empresa no tenía contexto suficiente). */
export const PERSONALIZATION = { true: { label: "Con contexto de la empresa", tone: "accent" }, false: { label: "Solo con el cargo", tone: "neutral" } };

export const RUN_OUTCOME = { ok: "Correcta", quota: "Sin cuota", timeout: "Tiempo agotado", invalid: "Respuesta inválida", unavailable: "No disponible", not_configured: "Sin configurar" };

const BRIEF_LABEL = { actividad: "Actividad", objetivos: "Objetivos", brechas: "Brechas", herramientas: "Herramientas", equipo: "Equipo", estilo: "Estilo" };
const TEAM_LABEL = { tamano: "Tamaño", areas: "Áreas", experiencia: "Experiencia", nivel_digital: "Nivel digital" };

const asList = (value) => (Array.isArray(value) ? value : [value]);
const hasValue = (value) => (Array.isArray(value) ? value.length > 0 : value && typeof value === "object" ? Object.keys(value).length > 0 : Boolean(value));

/** El resumen de la empresa con el que se generó un banco, en filas legibles (solo las que traen información). */
export function briefRows(brief) {
  if (!brief || typeof brief !== "object") return [];
  return Object.entries(BRIEF_LABEL)
    .filter(([key]) => hasValue(brief[key]))
    .map(([key, label]) => {
      const value = brief[key];
      if (key === "equipo") {
        return { label, items: Object.entries(value).map(([name, text]) => `${TEAM_LABEL[name] ?? name}: ${asList(text).join(", ")}`) };
      }
      return { label, items: asList(value).map(String) };
    });
}

export const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("es", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

export const formatTime = (value) => new Date(value).toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" });

/** Cargos que todavía necesitan que se pida su banco: los que no tienen o cuyo banco falló. */
export const pendingPositionKeys = (overview) => (overview?.positions ?? [])
  .filter((position) => ["none", "failed"].includes(position.state))
  .map((position) => position.positionKey);

/** Qué botones tiene cada fila según el estado de su banco. */
export function rowActions(position) {
  const bank = position.bank;
  return {
    generate: position.state === "none",
    retry: position.state === "failed",
    view: Boolean(bank),
    regenerate: position.state === "ready",
    retire: position.state === "ready",
    bank,
  };
}

/** Mensaje tras pedir los bancos: cuántos se pusieron en marcha y por qué los demás no. */
export function summarizeGenerate(result) {
  const count = (action) => result.results.filter((item) => item.action === action).length;
  const started = count("enqueued");
  const already = count("already_ready") + count("already_generating") + count("stale_context_kept");
  const parts = [];
  if (started) parts.push(`Se pusieron en marcha ${plural(started, "banco", "bancos")}`);
  if (already) parts.push(`${plural(already, "cargo ya tenía", "cargos ya tenían")} su banco`);
  if (count("not_in_roster")) parts.push(`${plural(count("not_in_roster"), "cargo no está", "cargos no están")} en la planta`);
  return parts.length ? `${parts.join(". ")}.` : "No había nada por generar.";
}

const secondsText = (seconds) => (seconds >= 120 ? `${Math.round(seconds / 60)} min` : `${seconds} s`);

/** Una línea en español para cada evento del registro. */
export function describeEvent(event) {
  const d = event.details ?? {};
  const variant = d.variant_no ?? event.variantNo;
  const ofVariant = variant ? ` (variante ${variant})` : "";
  switch (event.action) {
    case "bank_generation_requested": return `Se pidió generar el banco${d.variants ? ` con ${plural(d.variants, "variante", "variantes")}` : ""}`;
    case "context_snapshot_created": return "Se guardó el contexto de la empresa usado para generar";
    case "position_detected": return "Se detectó un cargo nuevo en la planta";
    case "job_started": return `Empezó a generarse${ofVariant}${d.attempt != null ? `, intento ${d.attempt + 1}` : ""}`;
    case "job_succeeded": return `Terminó la generación${ofVariant}`;
    case "job_retried": return `Se reintentará en ${secondsText(d.wait_seconds ?? 0)}${d.error_code ? ` — ${JOB_ERROR[d.error_code] ?? d.error_code}` : ""}`;
    case "job_failed": return `La generación falló${d.error_code ? `: ${JOB_ERROR[d.error_code] ?? d.error_code}` : ""}`;
    case "job_cancelled": return `Se canceló${d.reason ? `: ${JOB_ERROR[d.reason] ?? d.reason}` : ""}`;
    case "gemini_call": return `${d.purpose === "verify" ? "Revisión independiente de las respuestas" : "Llamada a Gemini"}${d.model ? ` (${d.model})` : ""}: ${RUN_OUTCOME[d.outcome] ?? d.outcome}, ${d.accepted ?? 0} de ${d.requested ?? 0} competencias`;
    case "quota_pause_started": return `Gemini sin cuota: la cola se pausó${d.retry_after_seconds ? ` ${secondsText(d.retry_after_seconds)}` : ""}`;
    case "quota_pause_ended": return "Se reanudó la cola";
    case "variant_ready": return `Variante ${variant ?? ""} lista`.replace("  ", " ");
    case "variant_failed": return `La variante ${variant ?? ""} falló`.replace("  ", " ");
    case "bank_ready": return "El banco quedó listo";
    case "bank_failed": return "El banco falló";
    case "bank_retired": return `Banco retirado${d.reason ? `: ${d.reason}` : ""}`;
    case "question_flagged": return `Pregunta marcada${d.reason ? `: ${d.reason}` : ""}`;
    case "question_retired": return "Pregunta retirada";
    case "auto_publish_paused": return `Publicación automática pausada${d.reason ? `: ${d.reason}` : ""}`;
    case "auto_publish_resumed": return "Publicación automática reanudada";
    case "exam_assigned": return "Examen asignado";
    case "exam_replaced": return "Examen reemplazado por el del nuevo cargo";
    case "cargo_changed_exam_kept": return "Cambió el cargo, pero se conservó el examen ya respondido";
    case "exam_opened": return "La persona abrió el examen";
    case "exam_submitted": return "La persona envió el examen";
    default: return event.action;
  }
}

/** De dónde vienen las competencias de un cargo: lo aprobado por Clarity pesa más que lo que sugiere la IA. */
export const skillsSource = (data) => {
  if (!data) return null;
  if (data.isCached && data.approved_by) return { label: "Aprobadas por Clarity", variant: "success" };
  if (data.isCached) return { label: "Guardadas de un examen anterior", variant: "info" };
  return { label: "Sugeridas por IA, sin aprobar", variant: "warning" };
};

export const DIFFICULTY = {
  basica: { label: "Básica", tone: "neutral" },
  intermedia: { label: "Intermedia", tone: "info" },
  avanzada: { label: "Avanzada", tone: "accent" },
};

/** Una llamada a Gemini sirve para generar preguntas o para revisarlas (la versión del prompt lo dice). */
export const runPurpose = (run) => (String(run.promptVersion ?? "").startsWith("verify") ? "Revisión" : "Generación");

const EVENT_TONES = {
  success: ["job_succeeded", "variant_ready", "bank_ready", "exam_assigned", "exam_submitted", "auto_publish_resumed", "quota_pause_ended"],
  danger: ["job_failed", "variant_failed", "bank_failed"],
  warning: ["job_retried", "quota_pause_started", "question_flagged", "auto_publish_paused", "cargo_changed_exam_kept", "exam_replaced"],
  neutral: ["job_cancelled", "bank_retired", "question_retired"],
};

/** Color de un evento del historial: verde si salió bien, rojo si falló, ámbar si pide atención, gris si se cerró, azul si es un paso más. */
export const eventTone = (action) => Object.entries(EVENT_TONES).find(([, actions]) => actions.includes(action))?.[0] ?? "info";

/** Las preguntas de una variante agrupadas por competencia, en el orden en que aparecen. */
export function groupBySkill(questions) {
  const groups = [];
  for (const question of questions) {
    let group = groups.find((item) => item.skillId === question.skillId);
    if (!group) groups.push((group = { skillId: question.skillId, skillName: question.skillName ?? "Competencia", questions: [] }));
    group.questions.push(question);
  }
  return groups;
}
