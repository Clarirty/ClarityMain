import { plural } from "@/lib/plural";

/** Fecha elegida (YYYY-MM-DD) → fin de ESE día en la hora local de quien asigna, como ISO. Vacío si no hay fecha válida. */
export function endOfLocalDay(dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText ?? "");
  if (!match) return "";
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day, 23, 59, 59);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/** Dentro de `days` días en formato YYYY-MM-DD (hora local). */
export function dateInDays(days, now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

/** Mañana en formato YYYY-MM-DD (hora local): la fecha límite mínima que acepta el servidor. */
export const tomorrowText = (now = new Date()) => dateInDays(1, now);

/** Resumen de lo que pasó, en lenguaje de quien asigna: solo lo que ocurrió, sin ceros. */
export function describeAssignment(summary = {}) {
  const done = (summary.assigned ?? 0) + (summary.upgraded ?? 0);
  const parts = [];
  if (done) parts.push(plural(done, "persona asignada", "personas asignadas"));
  if (summary.already_assigned) parts.push(plural(summary.already_assigned, "ya lo tenía asignado", "ya lo tenían asignado"));
  if (summary.already_completed) parts.push(plural(summary.already_completed, "ya lo completó", "ya lo completaron"));
  if (summary.not_eligible) parts.push(plural(summary.not_eligible, "no corresponde", "no corresponden"));
  return { text: parts.join(" · ") || "No hubo cambios.", ok: done > 0 || Boolean(summary.already_assigned) };
}
