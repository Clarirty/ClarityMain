// Mientras haya trabajos en marcha se mira seguido; en reposo, de vez en cuando.
export const POLL_ACTIVE_MS = 6000;
export const POLL_IDLE_MS = 30000;

/**
 * Lee datos una vez y luego de forma periódica: cada lectura programa la siguiente según lo que encontró (seguido si hay trabajos
 * en marcha, despacio si no). Con la pestaña oculta no lee; solo vuelve a mirar más tarde. Devuelve la función que lo detiene.
 *
 * `load(isCancelled)` guarda sus propios datos y devuelve si hay trabajo en marcha; si lanza, se sigue en reposo.
 */
export function startPolling(load) {
  let cancelled = false;
  let timer;
  const isCancelled = () => cancelled;

  function read() {
    return load(isCancelled)
      .then(working => (working ? POLL_ACTIVE_MS : POLL_IDLE_MS), () => POLL_IDLE_MS)
      .then(delay => { if (!cancelled) timer = setTimeout(tick, delay); });
  }

  function tick() {
    if (document.visibilityState === "visible") read();
    else timer = setTimeout(tick, POLL_IDLE_MS);
  }

  read();
  return () => { cancelled = true; clearTimeout(timer); };
}
