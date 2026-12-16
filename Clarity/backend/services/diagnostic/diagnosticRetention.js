/** Versiones que se conservan por persona: la vigente y las 2 anteriores. */
export const MAX_VERSIONS = 3;

/**
 * Dado lo que ya existe, decide qué se borra al guardar una versión nueva.
 * Conserva `max - 1` de las existentes (las más recientes) para que quepa la nueva.
 */
export function planRetention(existing, max = MAX_VERSIONS) {
  const oldestFirst = [...existing].sort((a, b) => a.version - b.version);
  const toDelete = oldestFirst.slice(0, Math.max(0, oldestFirst.length - (max - 1)));
  return { toDelete, requiresConfirmation: toDelete.length > 0 };
}
