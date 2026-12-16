import { zodFieldErrors } from '../utils/actionResult.js';

/**
 * Valida (y normaliza) `req.body` con un esquema de zod antes de llegar al
 * handler. Si no cumple responde 400 `{ error, fieldErrors }`; si cumple,
 * `req.body` queda con los datos ya validados.
 */
export const validateBody = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Revisa la información e inténtalo nuevamente.', fieldErrors: zodFieldErrors(parsed.error) });
  }
  req.body = parsed.data;
  next();
};
