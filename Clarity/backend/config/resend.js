import { Resend } from 'resend';

/**
 * Cliente de Resend. La clave sale solo de RESEND_API_KEY (Clarity/.env): no
 * hay valor de respaldo en el código, porque una clave escrita aquí viaja con
 * el repositorio y seguiría activa aunque se cambie la del .env.
 */
export function getResendClient(env = process.env) {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Falta RESEND_API_KEY en Clarity/.env: sin ella no se pueden enviar correos. Reinicia el backend después de agregarla.');
  }
  return new Resend(apiKey);
}

export const DEFAULT_FROM_EMAIL = 'Clarity Learning <onboarding@resend.dev>';

/** Remitente de todos los correos: RESEND_FROM_EMAIL, con una dirección del dominio verificado en Resend. */
export const getFromEmail = (env = process.env) => env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
