import express from 'express';
import { z } from 'zod';
import { getAuthEnv } from '../config/env.js';
import { DEV_LOGIN_EMAIL_DOMAIN } from '../config/devLogin.js';
import { getWorkosClient } from '../config/workos.js';
import { saveWorkosSession } from '../middleware/session.js';
import { asyncRoute } from '../utils/asyncRoute.js';

/**
 * POST /api/auth/dev-login  { email }
 *
 * Solo se monta cuando `isDevLoginEnabled()` (ver config/devLogin.js). Autentica contra WorkOS de pruebas con la
 * contraseña compartida de los usuarios `[QA]`, así la sesión es una de verdad (token firmado, rol, organización)
 * y todo el resto del backend la trata igual que a una persona que entró con Google.
 */
const router = express.Router();
const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320).refine((value) => value.endsWith(DEV_LOGIN_EMAIL_DOMAIN), 'Solo usuarios QA.'),
});

router.post('/dev-login', asyncRoute(async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: `El correo debe ser de un usuario QA (${DEV_LOGIN_EMAIL_DOMAIN}).` });

  const env = getAuthEnv();
  let auth;
  try {
    auth = await getWorkosClient().userManagement.authenticateWithPassword({
      clientId: env.WORKOS_CLIENT_ID,
      email: parsed.data.email,
      password: process.env.DEV_LOGIN_PASSWORD,
    });
  } catch (error) {
    console.warn('[dev-login] WorkOS rechazó el acceso:', error?.code ?? error?.message);
    return res.status(401).json({ error: 'No se pudo iniciar sesión con ese usuario QA.' });
  }

  await saveWorkosSession(req, res, auth);
  res.json({ ok: true, email: auth.user.email });
}));

export default router;
