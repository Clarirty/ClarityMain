import { z } from 'zod';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

// Mismo criterio que backend/config/supabase.js: el único .env vive en
// Clarity/.env y se resuelve de forma absoluta, no relativa al cwd.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Variables que necesita la capa de identidad (WorkOS + sesión propia).
 *
 * Se validan al arrancar y no bajo demanda: una clave faltante tiene que
 * romper el proceso al levantarlo, no a mitad de un login en producción.
 * Es el mismo criterio de ClarityAuth/lib/env.ts, portado a JS.
 *
 * Supabase queda fuera a propósito: backend/config/supabase.js ya lo valida
 * a su manera (incluida la verificación de que la clave sea service_role).
 */
const authEnvSchema = z.object({
  WORKOS_API_KEY: z.string().min(1, 'WORKOS_API_KEY es requerido'),
  WORKOS_CLIENT_ID: z.string().min(1, 'WORKOS_CLIENT_ID es requerido'),
  WORKOS_COOKIE_PASSWORD: z
    .string()
    .min(32, 'WORKOS_COOKIE_PASSWORD debe tener al menos 32 caracteres'),
  WORKOS_CLARITY_ORGANIZATION_ID: z
    .string()
    .min(1, 'WORKOS_CLARITY_ORGANIZATION_ID es requerido'),
  WORKOS_REDIRECT_URI: z.string().url('WORKOS_REDIRECT_URI debe ser una URL válida'),
  APP_URL: z.string().url('APP_URL debe ser una URL válida'),
});

let cached;

export function getAuthEnv() {
  if (!cached) {
    const parsed = authEnvSchema.safeParse(process.env);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      throw new Error(
        `Configuración de entorno inválida para la capa de identidad.\n` +
          `Revisa Clarity/.env (ver Clarity/.env.example):\n${detail}`
      );
    }
    cached = parsed.data;
  }
  return cached;
}
