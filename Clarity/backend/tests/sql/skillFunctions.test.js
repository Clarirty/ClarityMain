import { beforeEach, describe, expect, it } from 'vitest';
import { createFixtures, loadSchema } from './helpers/schema.js';

let db;
let f;

const item = (skill, category = 'Datos', subcategory = 'Análisis') => ({ skill, category, subcategory, description: '' });
const replace = (items, decisions = {}) =>
  f.one(`select replace_skill_taxonomy($1, $2) as result`, [JSON.stringify(items), JSON.stringify(decisions)]).then((row) => row.result);

describe('funciones de la taxonomía de habilidades', () => {
  beforeEach(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  it('conserva el id de las habilidades que siguen y crea las nuevas', async () => {
    const kept = await f.skill('Excel');
    const result = await replace([item(' excel '), item('SQL')]);
    expect(result).toMatchObject({ kept: 1, created: 1, dropped: 0 });
    expect(await f.rows(`select id, name from skills order by lower(name)`)).toEqual([
      { id: kept.id, name: 'excel' }, { id: expect.any(String), name: 'SQL' },
    ]);
    expect((await f.one(`select count(*)::int as n from skill_categories`)).n).toBe(1);
  });

  it('pide decidir qué pasa con una habilidad en uso que sale, y la reasigna en cursos, necesidades y metas', async () => {
    const old = await f.skill('Hojas de cálculo');
    const company = await f.company();
    const person = await f.user(company.id);
    const course = await f.course({ status: 'draft' });
    await db.query(`insert into course_skills (course_id, skill_id) values ($1, $2)`, [course.id, old.id]);
    await f.one(`select register_learning_content_need($1, $2, $3, 'diagnostic', 'Brecha')`, [company.id, person.id, old.id]);
    await db.query(`insert into learning_goals (user_id, company_id, goal_summary, interested_skill_ids) values ($1, $2, 'Aprender a fondo', $3)`,
      [person.id, company.id, [old.id]]);

    await expect(replace([item('Excel')])).rejects.toThrow(/TAXONOMY_DECISION_MISSING/);
    const result = await replace([item('Excel')], { [old.id]: 'Excel' });
    expect(result).toMatchObject({ created: 1, reassigned: 1 });
    const { id: excel } = await f.one(`select id from skills where name = 'Excel'`);
    expect(await f.rows(`select skill_id from course_skills where course_id = $1`, [course.id])).toEqual([{ skill_id: excel }]);
    expect(await f.rows(`select skill_id from learning_content_needs`)).toEqual([{ skill_id: excel }]);
    expect(await f.rows(`select interested_skill_ids from learning_goals`)).toEqual([{ interested_skill_ids: [excel] }]);
  });

  it('no deja tocar la taxonomía mientras la IA genera exámenes', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    await db.query(`insert into diagnostic_generation_jobs (kind, user_id, dedupe_key, requested_via, correlation_id)
      values ('assignment', $1, 'k', 'retry', gen_random_uuid())`, [person.id]);
    await expect(replace([item('Excel')])).rejects.toThrow(/TAXONOMY_GENERATION_ACTIVE/);
  });

  it('borra solo habilidades sin uso y quita las categorías que quedan vacías', async () => {
    const unused = await f.skill('Sin uso');
    const used = await f.skill('En uso');
    const course = await f.course({ status: 'draft' });
    await db.query(`insert into course_skills (course_id, skill_id) values ($1, $2)`, [course.id, used.id]);
    await expect(db.query(`select delete_skills($1)`, [[unused.id, used.id]])).rejects.toThrow(/SKILL_IN_USE: En uso/);
    expect((await f.one(`select delete_skills($1) as n`, [[unused.id]])).n).toBe(1);
    expect((await f.one(`select count(*)::int as n from skill_categories`)).n).toBe(1);
  });

  it('edita una habilidad y la mueve de categoría', async () => {
    const skill = await f.skill('Excel');
    await f.one(`select update_skill($1, 'Excel avanzado', 'Tablas dinámicas', 'Ofimática', 'Hojas') as id`, [skill.id]);
    const row = await f.one(`select s.name, s.description, sc.name as sub, c.name as cat from skills s
      join skill_subcategories sc on sc.id = s.subcategory_id join skill_categories c on c.id = sc.category_id`);
    expect(row).toEqual({ name: 'Excel avanzado', description: 'Tablas dinámicas', sub: 'Hojas', cat: 'Ofimática' });
  });
});
