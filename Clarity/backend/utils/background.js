/**
 * Lanza una tarea que no debe frenar la respuesta (un correo, por ejemplo) y no espera su resultado. Si falla,
 * solo queda en el registro: lo importante (guardar, aprobar, enviar a revisión) ya ocurrió. La tarea empieza
 * de inmediato, igual que si se esperara; lo único que cambia es que nadie la espera.
 */
export function inBackground(label, task) {
  const fail = (cause) => console.error(`[${label}] falló una tarea en segundo plano:`, cause);
  try {
    Promise.resolve(task()).catch(fail);
  } catch (cause) {
    fail(cause);
  }
}
