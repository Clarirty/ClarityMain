import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';
import { buildReplacementPlan } from '../../services/taxonomy/taxonomyReplacement.js';
import { challengeCompetencies } from '../../services/taxonomy/taxonomyGuards.js';

const EXCEL = randomUUID(), JIRA = randomUUID(), VIEJA = randomUUID(), SUELTA = randomUUID();
const row = (id, skill, category = 'Técnicas', subcategory = 'Ofimática') => ({ id, skill, description: '', subcategory_id: 'sub', subcategories: { name: subcategory, categories: { name: category } } });
const flat = (id, skill, category = 'Técnicas', subcategory = 'Ofimática') => ({ id, skill, category, subcategory });
const usage = (skill_id, fields = {}) => ({ skill_id, courses: 0, skill_questions: 0, bank_questions: 0, banks: 0, exam_questions: 0, exams: 0, people: 0, needs: 0, open_needs: 0, job_titles: 0, contexts: 0, used: Object.values(fields).some(Boolean), ...fields });
const item = (skill, category = 'Técnicas', subcategory = 'Ofimática') => ({ skill, category, subcategory });
// Las competencias de los desafíos reales: la lista final debe tenerlas para poder aplicarse.
const CHALLENGE_ITEMS = [...challengeCompetencies().values()].map(group => item(group.competency, 'Desafíos', 'Competencias'));
const NO_CHALLENGES = new Map();

describe('plan de reemplazo de la taxonomía', () => {
  const current = [flat(EXCEL, 'Contabilidad Básica'), flat(JIRA, 'Jira', 'Técnicas', 'Gestión'), flat(VIEJA, 'Comunicacion asertiva', 'Blandas', 'Equipos'), flat(SUELTA, 'Trello')];
  const used = [usage(EXCEL, { courses: 1 }), usage(JIRA, { exams: 2, exam_questions: 6, people: 2 }), usage(VIEJA, { needs: 3, open_needs: 1 }), usage(SUELTA)];

  it('separa las que siguen, las nuevas, las que salen sin uso y las que hay que decidir', () => {
    const plan = buildReplacementPlan({ current, usage: used, challenges: NO_CHALLENGES,
      items: [item('contabilidad básica'), item('Jira', 'Gestión', 'Ágil'), item('Comunicación asertiva', 'Blandas', 'Equipos'), item('Power BI')] });
    expect(plan.mode).toBe('replace');
    expect(plan.summary).toEqual({ final: 4, kept: 2, created: 2, removed: 1, toDecide: 1 });
    expect(plan.kept).toEqual([
      { id: EXCEL, skill: 'contabilidad básica', previous: 'Contabilidad Básica', moved: false },
      { id: JIRA, skill: 'Jira', previous: null, moved: true },
    ]);
    expect(plan.removed).toEqual([{ id: SUELTA, skill: 'Trello' }]);
    expect(plan.created.map(created => created.skill)).toEqual(['Comunicación asertiva', 'Power BI']);
    expect(plan.decisions).toHaveLength(1);
    expect(plan.decisions[0]).toMatchObject({ id: VIEJA, skill: 'Comunicacion asertiva', suggestion: 'Comunicación asertiva' });
    expect(plan.decisions[0].usage).toMatchObject({ needs: 3, open_needs: 1, courses: 0 });
    expect(plan.canApply).toBe(true);
  });

  it('sin taxonomía es una carga y todo es nuevo', () => {
    const plan = buildReplacementPlan({ current: [], usage: [], items: [item('Jira')], challenges: NO_CHALLENGES });
    expect(plan.mode).toBe('load');
    expect(plan.summary).toEqual({ final: 1, kept: 0, created: 1, removed: 0, toDecide: 0 });
  });

  it('no sugiere reemplazo si el nombre no es el mismo salvo tildes o espacios', () => {
    const plan = buildReplacementPlan({ current, usage: used, items: [item('Hojas de cálculo')], challenges: NO_CHALLENGES });
    expect(plan.decisions.map(decision => decision.suggestion)).toEqual([null, null, null]);
  });

  it('avisa qué desafíos se quedarían sin competencia y no deja aplicar', () => {
    const challenges = new Map([['jira', { competency: 'Jira', titles: ['El sprint del cierre'] }]]);
    const plan = buildReplacementPlan({ current, usage: used, items: [item('Contabilidad Básica')], challenges });
    expect(plan.challengeConflicts).toEqual([{ competency: 'Jira', titles: ['El sprint del cierre'] }]);
    expect(plan.canApply).toBe(false);
  });

  it('no deja aplicar mientras la IA genera exámenes', () => {
    const plan = buildReplacementPlan({ current, usage: used, items: [item('Jira')], challenges: NO_CHALLENGES, generationActive: true });
    expect(plan.canApply).toBe(false);
  });

  it('una habilidad repetida en la lista es un error', () => {
    expect(() => buildReplacementPlan({ current, usage: used, items: [item('Jira'), item(' jira ')], challenges: NO_CHALLENGES }))
      .toThrow('"jira" está repetida en la lista.');
  });
});

describe('rutas de cargar / reemplazar taxonomía', () => {
  beforeEach(() => {
    authAs.admin();
    state.tables.skills = { data: [row(EXCEL, 'Contabilidad Básica'), row(VIEJA, 'Contabilidad Intermedia')], error: null };
    state.tables['rpc:skill_usage'] = { data: [usage(EXCEL, { courses: 1 }), usage(VIEJA, { exams: 1, exam_questions: 3, people: 1 })], error: null };
    state.tables.diagnostic_generation_jobs = { data: null, count: 0, error: null };
    state.tables['rpc:replace_skill_taxonomy'] = { data: { kept: 1, created: 0, reassigned: 1 }, error: null };
  });
  const items = [item('Contabilidad Básica'), ...CHALLENGE_ITEMS];

  it('la vista previa no cambia nada y dice qué hay que decidir', async () => {
    const res = await request(app).post('/api/taxonomy/replace/preview').send({ items });
    expect(res.status).toBe(200);
    expect(res.body.decisions.map(decision => decision.skill)).toEqual(['Contabilidad Intermedia']);
    expect(res.body.canApply).toBe(true);
    expect(state.rpcCalls.map(call => call.name)).toEqual(['skill_usage']);
  });

  it('aplicar sin decidir una habilidad usada responde 409 y no toca la base', async () => {
    const res = await request(app).post('/api/taxonomy/replace').send({ items });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Contabilidad Intermedia');
    expect(state.rpcCalls.some(call => call.name === 'replace_skill_taxonomy')).toBe(false);
  });

  it('aplicar con las decisiones manda la lista limpia y las decisiones a la base en un solo paso', async () => {
    const res = await request(app).post('/api/taxonomy/replace').send({ items: [{ ...items[0], skill: '  Contabilidad Básica ' }, ...items.slice(1)], decisions: { [VIEJA]: 'Contabilidad Básica' } });
    expect(res.status).toBe(200);
    const call = state.rpcCalls.find(entry => entry.name === 'replace_skill_taxonomy');
    expect(call.args.p_items[0]).toEqual({ skill: 'Contabilidad Básica', category: 'Técnicas', subcategory: 'Ofimática', description: '' });
    expect(call.args.p_decisions).toEqual({ [VIEJA]: 'Contabilidad Básica' });
  });

  it('si falta una competencia de un desafío no aplica', async () => {
    const res = await request(app).post('/api/taxonomy/replace').send({ items: [item('Contabilidad Básica')], decisions: { [VIEJA]: null } });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('desafíos');
    expect(state.rpcCalls.some(call => call.name === 'replace_skill_taxonomy')).toBe(false);
  });

  it('si la IA está generando exámenes no aplica', async () => {
    state.tables.diagnostic_generation_jobs = { data: null, count: 1, error: null };
    const res = await request(app).post('/api/taxonomy/replace').send({ items, decisions: { [VIEJA]: null } });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('generando');
  });

  it('un error de la base llega como mensaje claro y sin detalles internos', async () => {
    state.tables['rpc:replace_skill_taxonomy'] = { data: null, error: { message: 'TAXONOMY_DECISION_MISSING: Contabilidad Intermedia' } };
    const res = await request(app).post('/api/taxonomy/replace').send({ items, decisions: { [VIEJA]: 'Contabilidad Básica' } }); // otro cuerpo: el middleware de idempotencia repite la respuesta de una POST idéntica
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('"Contabilidad Intermedia" empezó a usarse mientras revisabas el plan. Vuelve a revisarlo.');
  });
});

describe('borrar y editar habilidades no deja referencias sueltas', () => {
  const challengeName = CHALLENGE_ITEMS[0].skill;
  const CHALLENGE_SKILL = randomUUID();
  beforeEach(() => {
    authAs.admin();
    state.tables.skills = { data: [row(EXCEL, 'Contabilidad Básica'), row(CHALLENGE_SKILL, challengeName)], error: null };
    state.tables['rpc:delete_skills'] = { data: 1, error: null };
    state.tables['rpc:update_skill'] = { data: EXCEL, error: null };
  });

  it('borrar pasa por la base en un solo paso', async () => {
    const res = await request(app).delete(`/api/taxonomy/${EXCEL}`);
    expect(res.status).toBe(200);
    expect(state.rpcCalls).toEqual([{ name: 'delete_skills', args: { p_ids: [EXCEL] } }]);
  });

  it('una habilidad en uso no se borra y se explica cómo quitarla', async () => {
    state.tables['rpc:delete_skills'] = { data: null, error: { message: 'SKILL_IN_USE: Contabilidad Básica' } };
    const res = await request(app).post('/api/taxonomy/bulk-delete').send({ ids: [EXCEL] });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Reemplazar taxonomía');
  });

  it('la competencia de un desafío no se borra ni se renombra desde aquí', async () => {
    const remove = await request(app).post('/api/taxonomy/bulk-delete').send({ ids: [EXCEL, CHALLENGE_SKILL] });
    const rename = await request(app).put(`/api/taxonomy/${CHALLENGE_SKILL}`).send({ skill: `${challengeName} 2`, category: 'Técnicas', subcategory: 'Ofimática' });
    expect([remove.status, rename.status]).toEqual([409, 409]);
    expect(state.rpcCalls).toEqual([]);
  });

  it('editar cambia la habilidad (y su nombre en los cursos) en la base; lo que no llega se queda como estaba', async () => {
    const res = await request(app).put(`/api/taxonomy/${EXCEL}`).send({ skill: 'Contabilidad Esencial', description: 'Lo primero' });
    expect(res.status).toBe(200);
    expect(state.rpcCalls).toEqual([{ name: 'update_skill', args: { p_id: EXCEL, p_name: 'Contabilidad Esencial', p_description: 'Lo primero', p_category: 'Técnicas', p_subcategory: 'Ofimática' } }]);
  });

  it('un nombre repetido al editar responde 409', async () => {
    state.tables['rpc:update_skill'] = { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
    const res = await request(app).put(`/api/taxonomy/${EXCEL}`).send({ skill: 'Jira', category: 'Técnicas', subcategory: 'Ofimática' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Ya existe una habilidad con ese nombre.');
  });
});
