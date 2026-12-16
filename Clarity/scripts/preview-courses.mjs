// Vista local de QA con datos ficticios. No inicia Express ni se conecta a Supabase.
// npm run preview:courses — ?qa_role=Admin|Developer&qa_state=empty|quota|error|setup
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { canReadCourse, presentCourse, courseInputSchema, validatePublication } from '../backend/services/coursePolicy.js';
import { evaluateLearningOpportunity, rankLearningOpportunities, isAvailableForLearning, learningContextSchema, matchesLearningScope } from '../backend/services/learningPolicy.js';

process.env.VITE_API_URL = '/api';
const companyId = '00000000-0000-4000-8000-000000000001';
const secondCompanyId = '00000000-0000-4000-8000-000000000002';
const actorId = '00000000-0000-4000-8000-000000000003';
const developerId = '00000000-0000-4000-8000-000000000004';
const communicationSkillId = '00000000-0000-4000-8000-000000000006';
const teamSkillId = '00000000-0000-4000-8000-000000000007';
const taxonomy = [{ id: communicationSkillId, skill: 'Comunicación escrita' }, { id: teamSkillId, skill: 'Trabajo en equipo' }];
const routeForRole = role => role === 'Admin' ? '/admin/cursos' : role === 'Usuario' ? '/employee/explorar' : '/developer/cursos';
const stores = new Map();
const template = { description: 'Herramientas prácticas para comunicar ideas y colaborar mejor en el trabajo.', competencies: ['Comunicación escrita'], skill_ids: [communicationSkillId], duration_hours: 2, content_blocks: [{ id: 'reading', type: 'rich_text', title: 'El primer paso', order: 0, data: { text: '<h2>Comunica con claridad</h2><p>Define el propósito y el siguiente paso de tu mensaje.</p>' } }], created_at: '2026-10-20T10:00:00Z', audience_company_ids: [companyId], visibility: 'public' };

function fixtureStore(role, scenario) {
  const key = `${role}:${scenario}`;
  if (!stores.has(key)) {
    const owner = role === 'Admin' ? actorId : developerId;
    const ownCompany = role === 'Admin' ? companyId : null;
    stores.set(key, {
      limit: scenario === 'quota' ? 2 : 10,
      companies: [{ id: companyId, name: 'Empresa Horizonte' }, { id: secondCompanyId, name: 'Organización con un nombre largo para revisar distribución y legibilidad' }, ...(scenario === 'many' ? Array.from({ length: 55 }, (_, index) => ({ id: `00000000-0000-4000-8000-${String(index + 100).padStart(12, '0')}`, name: `Empresa de prueba ${String(index + 1).padStart(2, '0')}` })) : [])],
      courses: scenario === 'empty' ? [] : [
        { ...template, id: randomUUID(), title: 'Correos profesionales claros', status: 'published', created_by: owner, owner_company_id: ownCompany },
        { ...template, id: randomUUID(), title: 'Mi siguiente curso en preparación', status: 'draft', created_by: owner, owner_company_id: ownCompany },
        { ...template, id: randomUUID(), title: 'Colaboración entre equipos', status: 'published', visibility: 'global', created_by: developerId, owner_company_id: null },
        { ...template, id: randomUUID(), title: 'Borrador ajeno que nunca debe aparecer', status: 'draft', created_by: randomUUID(), owner_company_id: companyId },
      ], requests: new Map(), context: null, enrollments: new Map(),
    });
  }
  return stores.get(key);
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000_000) throw new Error('Contenido demasiado grande para esta vista de prueba.');
  }
  return body ? JSON.parse(body) : {};
}

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { host: '127.0.0.1', port: 5175, strictPort: true },
  plugins: [{ name: 'course-ui-fixtures', configureServer(vite) {
    vite.middlewares.use((req, res, next) => {
      const location = new URL(req.url, 'http://127.0.0.1:5175');
      if (location.pathname !== '/qa/view') return next();
      const width = Math.min(1600, Math.max(320, Number(location.searchParams.get('width')) || 390));
      const role = ['Admin', 'Usuario'].includes(location.searchParams.get('role')) ? location.searchParams.get('role') : 'Developer';
      const scenario = ['normal', 'empty', 'quota', 'error', 'setup', 'many'].includes(location.searchParams.get('state')) ? location.searchParams.get('state') : 'normal';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(`<html lang="es"><title>QA local de cursos</title><body style="margin:0;background:#e2e8f0;font-family:system-ui"><p style="margin:12px">Datos ficticios · ${width}px · ${role}</p><iframe title="Vista de cursos" style="width:${width}px;height:800px;border:1px solid #cbd5e1" src="${routeForRole(role)}?qa_role=${role}&qa_state=${scenario}"></iframe></body></html>`);
    });
    vite.middlewares.use('/api', async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      const send = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
      try {
        const referer = new URL(req.headers.referer || 'http://127.0.0.1:5175');
        const inferredRole = referer.pathname.startsWith('/employee/') ? 'Usuario' : referer.pathname.startsWith('/admin/') ? 'Admin' : 'Developer';
        const role = ['Admin', 'Usuario'].includes(referer.searchParams.get('qa_role')) ? referer.searchParams.get('qa_role') : inferredRole;
        const scenario = referer.searchParams.get('qa_state') || 'normal';
        const actor = { id: role === 'Developer' ? developerId : actorId, role, company_id: role === 'Developer' ? null : companyId };
        const store = fixtureStore(role, scenario);
        const path = req.url.split('?')[0];
        if (path === '/auth/me') return send(200, { authenticated: true, user: { ...actor, name: 'Cuenta de prueba local', full_name: 'Cuenta de prueba local', firstName: 'Cuenta', email: 'qa@example.test', accountStatus: 'active', linkedToLms: true, onboardingCompleted: true, cargoStatus: 'confirmed', route: routeForRole(role) } });
        if (scenario === 'error') return send(500, { error: 'No pudimos cargar esta información de prueba. Intenta de nuevo.' });
        if (scenario === 'setup') return send(503, { error: 'La gestión de cursos necesita una actualización de Clarity.', code: 'COURSE_SETUP_REQUIRED' });
        if (path === '/learning-insights/employee') return send(200, {
          stats: { generalProgress: 0, assignedCourses: 0, activeCourses: 0, pendingCourses: 0, currentDiagnostic: null },
          skills: [], diagnosticExams: { initial: null, current: null, improvement: null, completed: 0 }, activeCourses: [], upcomingTasks: [],
        });
        if (path === '/learning-insights/company') return send(200, {
          stats: { employees: 0, activeCourses: 0, pendingExams: 0, alerts: 0, contentNeeds: 0 }, activity: [], cohorts: [], alert: null,
        });
        if (path === '/learning/taxonomy') return send(200, taxonomy);
        if (path === '/learning/catalog') {
          const available = store.courses.filter(course => isAvailableForLearning(course, actor.company_id));
          const opportunities = rankLearningOpportunities(available.map(course => evaluateLearningOpportunity({ course, userId: actor.id, companyId: actor.company_id, context: store.context, enrollment: store.enrollments.get(course.id) })));
          return send(200, { learner: { user_id: actor.id, company_id: actor.company_id }, context: store.context, courses: opportunities.map(opportunity => ({ ...available.find(course => course.id === opportunity.course_id), opportunity })), role_evidence_available: false });
        }
        if (path === '/learning/context') {
          const parsed = learningContextSchema.parse(await readBody(req));
          if (!matchesLearningScope(actor, parsed)) return send(401, { error: 'Tu cuenta u organización cambió. Recarga la página.', code: 'SESSION_SCOPE_CHANGED' });
          if ((store.context?.version || 0) !== parsed.expected_version) return send(409, { error: 'Tus objetivos cambiaron en otra pestaña.', code: 'LEARNING_CONTEXT_CONFLICT' });
          store.context = { ...parsed, version: (store.context?.version || 0) + 1, user_id: actor.id, company_id: companyId };
          return send(200, store.context);
        }
        if (path === '/learning/assistant') {
          const body = await readBody(req);
          if (!matchesLearningScope(actor, body)) return send(401, { error: 'Tu cuenta u organización cambió. Recarga la página.', code: 'SESSION_SCOPE_CHANGED' });
          const { messages } = body;
          if (messages.length === 1) return send(200, { reply: '¿A quién presentarás el proyecto y qué te gustaría que esa persona entienda o decida?', course_ids: [], proposed_context: null });
          return send(200, { reply: 'Podemos trabajar la comunicación de tus resultados. Revisa esta propuesta y guarda tus objetivos si refleja lo que buscas.', course_ids: store.courses.filter(course => isAvailableForLearning(course, companyId)).slice(0, 1).map(course => course.id), proposed_context: { goal_summary: 'Presentar con claridad los resultados de mi proyecto.', project_context: messages[0].text, desired_outcome: messages[messages.length - 1].text, interested_skill_ids: [communicationSkillId] } });
        }
        if (path === '/learning/enrollments') {
          const body = await readBody(req);
          if (!matchesLearningScope(actor, body)) return send(401, { error: 'Tu cuenta u organización cambió. Recarga la página.', code: 'SESSION_SCOPE_CHANGED' });
          const course = store.courses.find(course => course.id === body.course_id);
          if (!course || !isAvailableForLearning(course, companyId)) return send(404, { error: 'Curso no disponible.' });
          if (!store.enrollments.has(course.id)) store.enrollments.set(course.id, { id: randomUUID(), status: 'in_progress' });
          return send(200, store.enrollments.get(course.id));
        }
        if (path.startsWith('/learning/courses/')) {
          const course = store.courses.find(course => course.id === path.split('/').pop());
          return course && isAvailableForLearning(course, companyId) ? send(200, { ...course, can_manage: false }) : send(404, { error: 'Curso no disponible.' });
        }
        const used = store.courses.filter(course => course.owner_company_id === companyId).length;
        if (path === '/courses/companies/search') {
          const query = new URL(req.url, 'http://127.0.0.1').searchParams.get('q')?.toLocaleLowerCase('es') || '';
          const found = store.companies.filter(company => (role === 'Developer' || company.id === companyId) && company.name.toLocaleLowerCase('es').includes(query));
          return send(200, { items: found.slice(0, 30), has_more: found.length > 30 });
        }
        if (path === '/courses/companies/lookup') {
          const ids = new URL(req.url, 'http://127.0.0.1').searchParams.get('ids')?.split(',') || [];
          return send(200, store.companies.filter(company => ids.includes(company.id) && (role === 'Developer' || company.id === companyId)).map(company => ({ id: company.id, name: company.name })));
        }
        if (path === '/courses/context') return send(200, { role, company_name: 'Empresa Horizonte', companies: store.companies.filter(company => role === 'Developer' || company.id === companyId).map(company => ({ ...company, used: company.id === companyId ? used : 0, course_creation_limit: store.limit })), quota: role === 'Admin' ? { used, limit: store.limit } : null, can_create: role === 'Developer' || used < store.limit });
        if (path === '/courses/taxonomy') return send(200, taxonomy);
        if (path === '/courses/content-needs') return send(200, []);
        if (path === '/courses' && req.method === 'GET') return send(200, store.courses.filter(course => canReadCourse(actor, course)).map(course => presentCourse(actor, course)));
        if (path === '/courses/quota-request') {
          const body = await readBody(req);
          if (!store.requests.has(body.request_key)) store.requests.set(body.request_key, randomUUID());
          return send(201, { id: store.requests.get(body.request_key) });
        }
        if (/^\/courses\/companies\/[^/]+\/limit$/.test(path)) { const body = await readBody(req); store.limit = body.limit; return send(200, { course_creation_limit: store.limit }); }
        if (req.method === 'DELETE') { store.courses = store.courses.filter(course => course.id !== path.split('/').pop()); return send(200, { message: 'Eliminado' }); }
        const parsed = courseInputSchema.parse(await readBody(req));
        validatePublication(actor, parsed);
        const courseId = path === '/courses' ? randomUUID() : path.split('/').pop();
        const existing = store.courses.find(course => course.id === courseId || course.creation_key === parsed.creation_key);
        if (!existing && role === 'Admin' && used >= store.limit) return send(409, { error: 'Alcanzaste el límite de cursos de tu empresa.', code: 'COURSE_LIMIT_REACHED' });
        const saved = { ...template, ...existing, ...parsed, id: existing?.id || courseId, created_by: existing?.created_by || actor.id, owner_company_id: existing?.owner_company_id || actor.company_id };
        store.courses = [...store.courses.filter(course => course.id !== saved.id), saved];
        send(200, presentCourse(actor, saved));
      } catch (error) { send(error.status || 400, { error: error.message }); }
    });
  } }],
});
await server.listen();
console.log('QA local con datos ficticios: http://127.0.0.1:5175/developer/cursos');
