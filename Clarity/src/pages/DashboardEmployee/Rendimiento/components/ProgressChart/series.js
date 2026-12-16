// Rampa de la marca (azul, cian y grises del design system): las líneas se distinguen por tono y trazo, sin volverse un arcoíris.
const PALETTE = ["#1D4ED8", "#0090CC", "#64748B", "#073B5E", "#33C9FF", "#94A3B8", "#2563EB", "#0B6FA8"];
const DASHES = [undefined, "6 4", "2 3", undefined, "6 4", "2 3", undefined, "6 4"];

/** Cuántas competencias se ven en la gráfica al entrar: las más bajas. */
export const DEFAULT_SELECTION = 3;

export const isEvaluated = item => item.current !== null && item.current !== undefined;

/** Las competencias evaluadas, de la más baja a la más alta (empate: por nombre). */
export const lowestFirst = competencies => competencies
  .filter(isEvaluated)
  .sort((a, b) => a.current - b.current || a.name.localeCompare(b.name, "es"));

/**
 * Color y trazo fijos de cada competencia, según su lugar en la lista que manda el servidor (ordenada por
 * nombre): la misma competencia se ve igual en la lista y en la gráfica. Pasadas las 8 primeras, el trazo
 * cambia para que dos líneas no queden idénticas.
 */
export const seriesStyles = competencies => new Map(competencies.map((item, index) => [item.skill_id, {
  color: PALETTE[index % PALETTE.length],
  dash: DASHES[(index + Math.floor(index / PALETTE.length)) % DASHES.length],
}]));
