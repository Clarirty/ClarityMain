/**
 * Forma común de respuesta de los endpoints de administración — mismo
 * contrato que `ActionResult<T>` en ClarityAuth (types/action.ts), para que
 * el frontend que los consuma (Fase 4) reciba siempre la misma forma:
 *
 *   { ok: true, data }
 *   { ok: false, error, fieldErrors? }
 *
 * `error` siempre es un mensaje legible; el detalle real se registra con
 * `console.error` en el propio endpoint, nunca se lo devuelve a quien pide.
 */

/** Aplana los errores de un `safeParse` de zod al formato { campo: mensaje }. */
export function zodFieldErrors(zodError) {
  return Object.fromEntries(
    Object.entries(zodError.flatten().fieldErrors).map(([key, value]) => [key, value?.[0] ?? ''])
  );
}

export function sendOk(res, data, status = 200) {
  res.status(status).json({ ok: true, data });
}

export function sendError(res, status, error, fieldErrors) {
  res.status(status).json(fieldErrors ? { ok: false, error, fieldErrors } : { ok: false, error });
}
