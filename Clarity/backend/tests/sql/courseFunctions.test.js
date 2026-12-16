import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { createFixtures, loadSchema } from './helpers/schema.js';

let db;
let f;

const QUIZ = { type: 'quiz', title: 'Prueba', data: { questions: [{ question: '¿Uno?', options: ['a', 'b'], correctIndex: 1 }] } };

function courseInput(fields = {}) {
  return {
    creation_key: randomUUID(), title: 'Curso', description: 'Descripción', status: 'published', visibility: 'public',
    audience_company_ids: [], skill_ids: [], content_blocks: [QUIZ], ...fields,
  };
}

const save = (actor, input, { courseId = null, owner = null } = {}) =>
  f.one(`select * from save_managed_course($1, $2, $3, $4, $5)`, [courseId, actor.id, actor.role, owner, JSON.stringify(input)]);

async function developer() {
  const company = await f.company();
  return f.user(company.id, { role: 'Developer' });
}

describe('funciones de cursos', () => {
  beforeAll(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  it('guarda el curso con sus competencias, empresas y pruebas, y no lo duplica si se reintenta', async () => {
    const dev = await developer();
    const company = await f.company();
    const skill = await f.skill();
    const input = courseInput({ audience_company_ids: [company.id], skill_ids: [skill.id] });
    const course = await save(dev, input);
    const again = await save(dev, input);
    expect(again.id).toBe(course.id);
    expect(course.published_at).not.toBeNull();
    expect(await f.rows(`select skill_id from course_skills where course_id = $1`, [course.id])).toEqual([{ skill_id: skill.id }]);
    expect(await f.rows(`select company_id from course_audiences where course_id = $1`, [course.id])).toEqual([{ company_id: company.id }]);
    const [quiz] = await f.rows(`select q.title, count(x.id)::int as questions from course_quizzes q
      join course_quiz_questions x on x.quiz_id = q.id where q.course_id = $1 group by q.title`, [course.id]);
    expect(quiz).toEqual({ title: 'Prueba', questions: 1 });
    // La vista que lee la API arma las competencias por nombre, las empresas destino y cuántos bloques tiene.
    const view = await f.one(`select competencies, skill_ids, audience_company_ids, lesson_count from course_catalog where id = $1`, [course.id]);
    expect(view).toEqual({ competencies: [skill.name], skill_ids: [skill.id], audience_company_ids: [company.id], lesson_count: input.content_blocks.length });
  });

  it('exige de 1 a 3 competencias existentes y empresas destino si el curso es público', async () => {
    const dev = await developer();
    const skills = await Promise.all([f.skill(), f.skill(), f.skill(), f.skill()]);
    await expect(save(dev, courseInput({ skill_ids: [] }))).rejects.toThrow(/INVALID_COMPETENCIES/);
    await expect(save(dev, courseInput({ skill_ids: skills.map((s) => s.id) }))).rejects.toThrow(/INVALID_COMPETENCIES/);
    await expect(save(dev, courseInput({ skill_ids: [randomUUID()] }))).rejects.toThrow(/INVALID_COMPETENCIES/);
    await expect(save(dev, courseInput({ skill_ids: [skills[0].id] }))).rejects.toThrow(/AUDIENCE_REQUIRED/);
  });

  it('no deja que un Admin publique para todas las empresas ni edite el curso de otra', async () => {
    const company = await f.company();
    const admin = await f.user(company.id, { role: 'Admin' });
    const skill = await f.skill();
    await expect(save(admin, courseInput({ visibility: 'global', skill_ids: [skill.id] }), { owner: company.id })).rejects.toThrow(/COURSE_FORBIDDEN/);

    const other = await f.company();
    const otherAdmin = await f.user(other.id, { role: 'Admin' });
    const course = await save(otherAdmin, courseInput({ skill_ids: [skill.id], audience_company_ids: [other.id] }), { owner: other.id });
    await expect(save(admin, courseInput({ skill_ids: [skill.id] }), { courseId: course.id, owner: company.id })).rejects.toThrow(/COURSE_FORBIDDEN/);
  });

  it('respeta el cupo de cursos propios de la empresa', async () => {
    const company = await f.company({ courseLimit: 1 });
    const admin = await f.user(company.id, { role: 'Admin' });
    const skill = await f.skill();
    await save(admin, courseInput({ status: 'draft', skill_ids: [skill.id] }), { owner: company.id });
    await expect(save(admin, courseInput({ status: 'draft', skill_ids: [skill.id] }), { owner: company.id })).rejects.toThrow(/COURSE_LIMIT_REACHED/);
  });

  it('al borrar un curso reabre sus necesidades y las pasa a otro curso publicado de la misma competencia', async () => {
    const dev = await developer();
    const company = await f.company();
    const person = await f.user(company.id);
    const skill = await f.skill();
    const first = await save(dev, courseInput({ skill_ids: [skill.id], visibility: 'global' }));
    await f.one(`select register_learning_content_need($1, $2, $3, 'diagnostic', 'Brecha')`, [company.id, person.id, skill.id]);
    await f.one(`select fulfill_learning_content_needs($1)`, [first.id]);

    const second = await save(dev, courseInput({ skill_ids: [skill.id], visibility: 'global', status: 'draft' }));
    await f.one(`update courses set status = 'published' where id = $1 returning id`, [second.id]);
    const result = await f.one(`select delete_course_cascade($1) as result`, [first.id]);
    expect(result.result).toEqual({ enrollments: 1, reopened_needs: 1 });
    const [enrollment] = await f.rows(`select course_id, origin from learning_enrollments where user_id = $1`, [person.id]);
    expect(enrollment).toEqual({ course_id: second.id, origin: 'diagnostic' });
  });

  it('un curso obligatorio de Clarity llega a quienes se capacitan, con el plazo del curso', async () => {
    const company = await f.company();
    const worker = await f.user(company.id);
    const admin = await f.user(company.id, { role: 'Admin' });
    const course = await f.course({ visibility: 'global', dueDays: 10 });
    const assigned = await f.one(`select set_company_course_access($1, $2, $3, 'mandatory', '{}', '{}') as n`, [course.id, company.id, admin.id]);
    expect(assigned.n).toBe(1);
    const rows = await f.rows(`select user_id, origin, extract(day from due_at - assigned_at)::int as days
      from learning_enrollments where course_id = $1`, [course.id]);
    expect(rows).toEqual([{ user_id: worker.id, origin: 'company', days: 10 }]);
    await expect(db.query(`select set_company_course_access($1, $2, $3, 'unlisted', '{}', '{}')`, [course.id, company.id, admin.id]))
      .rejects.toThrow(/RECIPIENTS_REQUIRED/);
  });

  it('un curso no listado solo llega a su grupo, también a quien entra al grupo después', async () => {
    const company = await f.company();
    const inGroup = await f.user(company.id);
    const outside = await f.user(company.id);
    const group = await f.one(`insert into company_groups (company_id, name) values ($1, 'Ventas') returning id`, [company.id]);
    await db.query(`insert into company_group_members (group_id, user_id) values ($1, $2)`, [group.id, inGroup.id]);
    const course = await f.course({ owner: company.id, unlisted: true });
    await db.query(`select set_course_recipients($1, $2, '{}', $3)`, [course.id, company.id, [group.id]]);
    expect((await f.one(`select assign_mandatory_course($1) as n`, [course.id])).n).toBe(1);

    await db.query(`insert into company_group_members (group_id, user_id) values ($1, $2)`, [group.id, outside.id]);
    expect((await f.one(`select sync_mandatory_courses($1, $2) as n`, [outside.id, company.id])).n).toBe(1);
    const other = await f.company();
    await expect(db.query(`select set_course_recipients($1, $2, '{}', $3)`, [course.id, other.id, [group.id]])).rejects.toThrow(/RECIPIENTS_FORBIDDEN/);
  });

  it('pide más cupo con un ticket y no lo duplica si se repite el envío', async () => {
    const company = await f.company();
    const admin = await f.user(company.id, { role: 'Admin' });
    const key = randomUUID();
    const call = () => f.one(`select request_course_quota($1, $2, $3, 'Necesitamos más cursos') as id`, [key, admin.id, company.id]);
    const first = await call();
    expect((await call()).id).toBe(first.id);
    const ticket = await f.one(`select title, status, ticket_number from support_tickets where id = $1`, [first.id]);
    expect(ticket).toMatchObject({ title: 'Ampliación del cupo de cursos', status: 'pending' });
  });
});
