export const skillsText = (count) => `${count} ${count === 1 ? "habilidad" : "habilidades"}`;

/** Resumen de lo que cambió al cargar o reemplazar la taxonomía, para el aviso final. */
export function replacementSummary(result) {
  const parts = [`${result.kept} siguen`, `${result.created} nuevas`];
  if (result.reassigned) parts.push(`${result.reassigned} reasignadas`);
  if (result.dropped) parts.push(`${result.dropped} quitadas`);
  return parts.join(", ");
}
