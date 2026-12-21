import { createHash } from 'node:crypto';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

const build = (limit, message, extra = {}) =>
  rateLimit({
    windowMs: FIFTEEN_MINUTES,
    ...extra,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: message },
  });

/**
 * Tope general por IP. Es generoso a propósito: una empresa entera puede salir
 * a internet por la misma IP, así que esto frena abusos automatizados, no el
 * uso normal de varias personas a la vez.
 */
export const apiLimiter = build(3000, 'Demasiadas solicitudes. Inténtalo de nuevo en unos minutos.');

/**
 * Tope por sesión: quien tiene cookie de sesión cuenta aparte de los demás aunque compartan IP
 * (una empresa entera detrás de una misma salida); sin cookie cuenta por IP. La cookie va
 * sellada y se usa solo como huella, nunca se lee ni se guarda. Solo cuenta la cookie de sesión:
 * añadir otras cookies a la petición no cambia la clave.
 */
const SESSION_COOKIE = /(?:^|;\s*)clarity_session=([^;]+)/;

export const sessionKey = (req) => {
  const sealed = SESSION_COOKIE.exec(req.headers.cookie ?? '')?.[1];
  return sealed ? `s:${createHash('sha256').update(sealed).digest('hex')}` : ipKeyGenerator(req.ip ?? '');
};

/**
 * Clave de los topes por acción (correos al equipo): la PERSONA de la sesión, no la cookie. La cookie sellada se
 * reescribe cada vez que se renueva el token de WorkOS, y con ella el tope se reiniciaba sin que nadie lo notara.
 * Estos topes se montan después de la autenticación; sin sesión se cae a la huella de la cookie y, sin ella, a la IP.
 */
export const actionKey = (req) => {
  const person = req.auth?.userId ?? req.auth?.lmsUserId;
  return person ? `u:${person}` : sessionKey(req);
};

export const userLimiter = build(1500, 'Demasiadas solicitudes. Inténtalo de nuevo en unos minutos.', { keyGenerator: sessionKey });

/** Rutas sin sesión (inicio de login, retorno de Google, invitaciones). */
export const publicAuthLimiter = build(100, 'Demasiados intentos. Inténtalo de nuevo en unos minutos.');

/**
 * Formulario público de la landing (solicitud de acceso): sin sesión, así que cuenta por IP y por hora.
 * Una empresa real lo envía una vez; esto frena a quien lo use para inundar la bandeja del equipo.
 */
export const accessRequestLimiter = build(5, 'Recibimos varias solicitudes seguidas. Intente de nuevo en un rato.', {
  windowMs: ONE_HOUR,
  // Un formulario mal llenado (400) no gasta el cupo de quien luego lo envía bien. Lo que frena el abuso es lo que se acepta.
  skipFailedRequests: true,
});

/** Rutas que envían correo desde el dominio de Clarity. */
export const emailLimiter = build(10, 'Demasiados correos de prueba. Inténtalo de nuevo en unos minutos.');

/**
 * Acciones que mandan correo al equipo de Clarity (crear ticket, pedir cupo, guardar el contexto de
 * aprendizaje): por sesión y por hora, para que nadie pueda inundar la bandeja ni gastar el envío.
 */
export const notifyingWriteLimiter = build(20, 'Hiciste muchas solicitudes seguidas. Inténtalo de nuevo en un rato.', {
  windowMs: ONE_HOUR,
  keyGenerator: actionKey,
  skip: (req) => req.method === 'GET',
});

/**
 * Generar o regenerar bancos de preguntas gasta cuota de Gemini: por persona y por hora. Pedir lo mismo dos veces no
 * duplica nada (el servicio es idempotente); este tope frena el clic repetido y el abuso.
 */
export const bankGenerationLimiter = build(30, 'Pediste generar exámenes muchas veces seguidas. Inténtalo de nuevo en un rato.', {
  windowMs: ONE_HOUR,
  keyGenerator: actionKey,
});

/**
 * Respuestas y cambios de estado de un ticket: también mandan correo, pero un soporte atiende muchos tickets
 * por hora, así que el tope es más holgado que el de crear tickets (por sesión y por hora).
 */
export const ticketReplyLimiter = build(60, 'Hiciste muchas respuestas seguidas. Inténtalo de nuevo en un rato.', {
  windowMs: ONE_HOUR,
  keyGenerator: actionKey,
});

/**
 * Intentos de un quiz: por persona y por evaluación, por hora. El servicio ya limita los intentos (5 por hora, 15
 * por día) pero los cuenta leyendo y luego insertando, y 100 peticiones simultáneas pueden ver "0 intentos" a la
 * vez. Este tope cuenta antes de entrar a la ruta, en un solo paso, así que una ráfaga queda acotada. Deja margen
 * sobre el límite del servicio (8 frente a 5) para reintentos por red; el límite exacto sigue siendo el del servicio.
 */
export const quizAttemptLimiter = build(8, 'Hiciste varios intentos seguidos. Repasa el módulo y vuelve a intentarlo en un rato.', {
  windowMs: ONE_HOUR,
  keyGenerator: (req) => `${actionKey(req)}:${req.params.id}:${req.params.blockId}`,
});

/**
 * Respuestas de un desafío: por persona y por desafío, cada 15 minutos. Una escena tiene pocos pasos, así que el
 * tope deja repetirla varias veces y solo frena ráfagas automatizadas.
 */
export const challengeActionLimiter = build(120, 'Respondiste muy seguido. Espera un momento y vuelve a intentarlo.', {
  keyGenerator: (req) => `${actionKey(req)}:${req.params.id}`,
});
