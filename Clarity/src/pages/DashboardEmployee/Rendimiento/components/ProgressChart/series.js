// Paleta categórica del sistema (--chart-*): cada competencia con un color propio, el mismo en la lista y en la gráfica.
// El primer color (--chart-1) queda para la línea del promedio.
const PALETTE = ["var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)", "var(--chart-7)", "var(--chart-8)"];
const DASHES = [undefined, "6 4", "2 3", undefined, "6 4", "2 3", undefined];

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
