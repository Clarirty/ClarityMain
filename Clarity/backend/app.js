import './config/zod.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getAuthEnv } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sameOriginWrites } from './middleware/sameOrigin.js';
import { accessRequestLimiter, apiLimiter, emailLimiter, publicAuthLimiter, userLimiter } from './middleware/rateLimits.js';
import { requestLogger } from './middleware/requestLogger.js';
import { auditTrail } from './middleware/auditTrail.js';
import { idempotency } from './middleware/idempotency.js';
import { requireAdmin } from './middleware/requireAdmin.js';
import { requireAuth } from './middleware/requireAuth.js';
import { denyProvider } from './middleware/denyProvider.js';
import { requireProvider } from './middleware/requireProvider.js';
import accessRequestRoutes from './routes/accessRequestRoutes.js';
import providerCourseRoutes from './routes/providerCourseRoutes.js';
import providerTaxonomyRoutes from './routes/providerTaxonomyRoutes.js';
import providerTeamRoutes from './routes/providerTeamRoutes.js';
import adminProviderRoutes from './routes/adminProviderRoutes.js';
import devAuthRoutes from './routes/devAuthRoutes.js';
import { isDevLoginEnabled } from './config/devLogin.js';
import { requireLearner } from './middleware/requireLearner.js';
import authRoutes from './routes/authRoutes.js';
import onboardingRoutes from './routes/onboardingRoutes.js';
import userRoutes from './routes/userRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import learningRoutes from './routes/learningRoutes.js';
import { learnerRouter as challengeRoutes, adminRouter as challengeAdminRoutes } from './routes/challengeRoutes.js';
import streakRoutes from './routes/streakRoutes.js';
import learningInsightsRoutes from './routes/learningInsightsRoutes.js';
import companyProfileRoutes from './routes/companyProfileRoutes.js';
import diagnosticRoutes from './routes/diagnosticRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import companyContextRoutes from './routes/companyContextRoutes.js';
import courseRoutes from './routes/courseRoutes.js';
import taxonomyRoutes from './routes/taxonomyRoutes.js';
import templateRoutes from './routes/templateRoutes.js';
import laboratoryRoutes from './routes/laboratoryRoutes.js';
import adminCompanyRoutes from './routes/adminCompanyRoutes.js';
import adminUserRoutes from './routes/adminUserRoutes.js';
import adminTeamRoutes from './routes/adminTeamRoutes.js';
import employeeTemplateRoutes from './routes/employeeTemplateRoutes.js';

// Valida la configuración de identidad al arrancar: una clave faltante tiene
// que romper acá, no a mitad de un login.
const authEnv = getAuthEnv();

const app = express();

app.disable('x-powered-by');

// Detrás de un proxy inverso (Nginx, un balanceador, Render, etc.) la IP real
// del cliente viene en X-Forwarded-For: sin esto, el límite de peticiones se
// aplicaría a la IP del proxy y no a la de cada persona. Ver .env.example.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number.isNaN(Number(process.env.TRUST_PROXY)) ? process.env.TRUST_PROXY : Number(process.env.TRUST_PROXY));
}

app.use(requestLogger);
app.use(helmet());

// `credentials: true` es lo que permite que el navegador mande la cookie de
// sesión en peticiones cross-origin (el front vive en otro puerto). Con eso,
// el origen ya no puede ser `*`: hay que nombrarlo explícitamente.
app.use(
  cors({
    origin: authEnv.APP_URL,
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  })
);
// Las escrituras solo se aceptan desde el origen de la app (ver middleware/sameOrigin.js).
app.use('/api', sameOriginWrites(authEnv.APP_URL));
// Tamaño máximo del cuerpo según la ruta: solo los cursos y los adjuntos de
// tickets llevan imágenes en base64; las cargas masivas de taxonomía y los
// exámenes llevan listas largas. El resto no necesita más de 100 KB. El
// primer parser que lee el cuerpo gana, por eso van de mayor a menor.
// Esos cuerpos grandes (imágenes en base64) solo se leen de quien ya tiene sesión válida: sin sesión, 401 antes de
// gastar memoria y CPU en 10 MB. `requireAuth` no repite el trabajo cuando se vuelve a montar más abajo.
// El tope por IP va antes que la autenticación: una petición sin sesión también cuenta (y también escribe en el registro).
app.use('/api', apiLimiter);
app.use(['/api/courses', '/api/provider/courses', '/api/tickets'], requireAuth, express.json({ limit: '10mb' }));
// `auditTrail` va primero para que un intento sin sesión (401) también quede en el registro; no se duplica más abajo.
app.use(['/api/taxonomy', '/api/provider/taxonomy', '/api/laboratory'], auditTrail, requireAuth, express.json({ limit: '2mb' }));
app.use(express.json({ limit: '100kb' }));

app.use('/api', userLimiter);
// Una misma escritura repetida (doble clic, reintento) no se aplica dos veces. El login no entra: sus rutas son redirecciones.
app.use('/api', (req, res, next) => (req.path.startsWith('/auth') ? next() : idempotency(req, res, next)));

// Constancia de quién modificó qué (tabla `request_log`) en las rutas que escriben datos.
app.use(
  [
    '/api/admin', '/api/courses', '/api/provider', '/api/taxonomy', '/api/templates', '/api/laboratory', '/api/tickets', '/api/company-context',
    '/api/learning', '/api/learning-insights', '/api/company-profile', '/api/diagnostic',
  ],
  auditTrail
);

// Rutas de la API
app.use(['/api/auth/login', '/api/auth/callback', '/api/auth/accept-invite'], publicAuthLimiter);
// Login de desarrollo: solo se monta con todas las guardas de config/devLogin.js; en cualquier otro caso la ruta no existe.
if (isDevLoginEnabled()) {
  console.warn('[dev-login] ACTIVO: POST /api/auth/dev-login permite entrar como usuarios [QA]. Solo para desarrollo.');
  app.use('/api/auth', devAuthRoutes);
}
app.use('/api/auth', authRoutes);
app.use('/api/auth', onboardingRoutes);
// Formulario de la landing: público (sin sesión), con su propio tope por IP.
app.use('/api/access-requests', accessRequestLimiter, accessRequestRoutes);
// Listados de solo lectura para selectores; cada ruta declara su protección.
app.use('/api/users', userRoutes);
// Tickets: lo usan tanto Developer (Tickets) como Admin de empresa cliente
// (Soporte) — cualquier sesión válida alcanza, no hace falta ser del equipo.
app.use('/api/tickets', requireAuth, denyProvider, ticketRoutes);
// Contexto de la propia empresa (cuestionario del responsable + reescritura con IA).
app.use('/api/company-context', requireAuth, companyContextRoutes);
// El resto (métricas, cursos, taxonomía, plantillas de correo, laboratorio de
// IA) hoy solo lo consume el módulo Developer — requireAdmin (membresía en
// la Organization interna), igual que /api/admin/*.
app.use('/api/dashboard', requireAdmin, dashboardRoutes);
// Cursos: el router comprueba que sea del equipo de Clarity (Developer) o administrador activo de una empresa.
app.use('/api/courses', requireAuth, denyProvider, courseRoutes);
// Aprendizaje de la persona de la sesión: cada ruta se limita a su propia identidad y empresa.
app.use('/api/learning', requireAuth, denyProvider, requireLearner, learningRoutes);
app.use('/api/learning-insights', requireAuth, denyProvider, learningInsightsRoutes);
// Desafíos: los de la persona de la sesión, y su gestión (solo el equipo de Clarity, ver challengeRoutes).
app.use('/api/challenges', requireAuth, denyProvider, challengeRoutes);
app.use('/api/challenge-admin', requireAuth, denyProvider, challengeAdminRoutes);
// Racha de práctica: días seguidos avanzando en cursos o terminando desafíos (ver streakService).
app.use('/api/streak', requireAuth, denyProvider, streakRoutes);
app.use('/api/company-profile', requireAuth, denyProvider, companyProfileRoutes);
app.use('/api/diagnostic', requireAuth, denyProvider, diagnosticRoutes);
// Cursos de los proveedores (corporaciones externas): requireProvider deja en
// req.provider el alcance (corporación y rol) y cada operación lo verifica.
app.use('/api/provider/courses', requireProvider, providerCourseRoutes);
app.use('/api/provider/taxonomy', requireProvider, providerTaxonomyRoutes);
app.use('/api/provider/team', requireProvider, providerTeamRoutes);
app.use('/api/taxonomy', requireAdmin, taxonomyRoutes);
app.use('/api/templates/test', emailLimiter);

app.use('/api/templates', requireAdmin, templateRoutes);
app.use('/api/laboratory', requireAdmin, laboratoryRoutes);

// Panel de administración (empresas, usuarios, equipo admin) — puerto de
// actions/*.ts de ClarityAuth. Todo detrás de requireAdmin: exige sesión y
// membresía activa en la Organization interna de Clarity Learning.
app.use('/api/admin/companies', requireAdmin, adminCompanyRoutes);
app.use('/api/admin/users', requireAdmin, adminUserRoutes);
app.use('/api/admin/providers', requireAdmin, adminProviderRoutes);
app.use('/api/admin/admins', requireAdmin, adminTeamRoutes);
app.use('/api/admin/employee-template', requireAdmin, employeeTemplateRoutes);

// Ruta de healthcheck
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Backend running' });
});

// Una ruta de la API que no existe responde JSON, igual que el resto de errores (antes salía una página HTML).
app.use('/api', (req, res) => res.status(404).json({ error: 'Esa ruta no existe.', code: 'ROUTE_NOT_FOUND' }));

app.use(errorHandler);

export default app;
