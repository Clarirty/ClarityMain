import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { createFixtures, loadSchema } from './helpers/schema.js';

let db;
let f;

const assign = (company, course, users, assignedBy = null) => f.rows(
  `select user_id, outcome from assign_course_to_users($1, $2, $3, now() + interval '7 days', $4) order by outcome`,
  [company.id, course.id, users.map((u) => u.id), assignedBy],
);

describe('funciones de aprendizaje', () => {
  beforeAll(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  it('asigna un curso propio de la empresa (aunque sea no listado) e informa el resultado de cada persona', async () => {
    const company = await f.company();
    const fresh = await f.user(company.id);
    const selfEnrolled = await f.user(company.id);
    const done = await f.user(company.id);
    const admin = await f.user(company.id, { role: 'Admin' });
    const course = await f.course({ owner: company.id, unlisted: true });
    await db.query(`insert into learning_enrollments (user_id, company_id, course_id) values ($1, $3, $4), ($2, $3, $4)`,
      [selfEnrolled.id, done.id, company.id, course.id]);
    await db.query(`update learning_enrollments set status = 'completed' where user_id = $1`, [done.id]);

    const result = await assign(company, course, [fresh, selfEnrolled, done, admin], admin.id);
    expect(result).toEqual([
      { user_id: done.id, outcome: 'already_completed' },
      { user_id: fresh.id, outcome: 'assigned' },
      { user_id: admin.id, outcome: 'not_eligible' },
      { user_id: selfEnrolled.id, outcome: 'upgraded' },
    ]);
  });

  it('el Admin recibe cursos si su empresa lo capacita, y nadie recibe uno que la empresa no ve', async () => {
    const company = await f.company({ adminsTrain: true });
    const admin = await f.user(company.id, { role: 'Admin' });
    const foreign = await f.course({ owner: (await f.company()).id });
    expect(await assign(company, await f.course({ owner: company.id }), [admin])).toEqual([{ user_id: admin.id, outcome: 'assigned' }]);
    await expect(assign(company, foreign, [admin])).rejects.toThrow(/COURSE_NOT_FOUND/);
  });

  it('solo deja inscribirse por cuenta propia en cursos del catálogo', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const listed = await f.course({ visibility: 'global' });
    const unlisted = await f.course({ owner: company.id, unlisted: true });
    const draft = await f.course({ visibility: 'global', status: 'draft' });
    const enrollment = await f.one(`select * from enroll_in_available_course($1, $2, $3)`, [person.id, company.id, listed.id]);
    expect(enrollment).toMatchObject({ origin: 'self', status: 'in_progress' });
    for (const course of [unlisted, draft]) {
      await expect(db.query(`select enroll_in_available_course($1, $2, $3)`, [person.id, company.id, course.id])).rejects.toThrow(/COURSE_NOT_FOUND/);
    }
  });

  it('una necesidad abierta se cubre al publicarse un curso de su competencia, con el plazo del curso', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const skill = await f.skill();
    await f.one(`select register_learning_content_need($1, $2, $3, 'diagnostic', 'Brecha')`, [company.id, person.id, skill.id]);
    await f.one(`select register_learning_content_need($1, $2, $3, 'diagnostic', 'Otra vez')`, [company.id, person.id, skill.id]);
    const course = await f.course({ visibility: 'global', dueDays: 5 });
    await db.query(`insert into course_skills (course_id, skill_id) values ($1, $2)`, [course.id, skill.id]);
    expect((await f.one(`select fulfill_learning_content_needs($1) as n`, [course.id])).n).toBe(1);
    const enrollment = await f.one(`select origin, extract(day from due_at - assigned_at)::int as days from learning_enrollments where user_id = $1`, [person.id]);
    expect(enrollment).toEqual({ origin: 'diagnostic', days: 5 });
    expect(await f.rows(`select status, reason from learning_content_needs where user_id = $1`, [person.id])).toEqual([{ status: 'fulfilled', reason: 'Otra vez' }]);
  });

  it('guarda el avance y limita los intentos de prueba por hora', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const course = await f.course({ visibility: 'global' });
    const { id } = await f.one(`select id from enroll_in_available_course($1, $2, $3)`, [person.id, company.id, course.id]);
    const saved = await f.one(`select * from save_learning_progress($1, $2, $3, $4, true)`,
      [id, person.id, company.id, JSON.stringify({ completed_block_ids: ['b1'], last_block_id: 'b1' })]);
    expect(saved.status).toBe('completed');
    await expect(db.query(`select save_learning_progress($1, $2, $3, '{}', false)`, [id, person.id, company.id])).rejects.toThrow(/INVALID_LEARNING_PROGRESS/);

    const attempt = () => f.one(`select record_learning_quiz_attempt($1, 'q1', '[0]', 1, 1, true, 2, 10) as result`, [id]);
    expect([(await attempt()).result, (await attempt()).result, (await attempt()).result]).toEqual(['OK', 'OK', 'HOUR_LIMIT']);
  });

  it('guarda la meta de aprendizaje con control de versión', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const skill = await f.skill();
    const goal = { goal_summary: 'Mejorar mis reportes', interested_skill_ids: [skill.id] };
    const save = (version, value) => f.one(`select * from save_learning_goal($1, $2, $3, $4)`, [person.id, company.id, version, JSON.stringify(value)]);
    expect((await save(0, goal)).version).toBe(1);
    expect((await save(0, goal)).version).toBe(1);
    await expect(save(0, { ...goal, goal_summary: 'Otra meta distinta' })).rejects.toThrow(/LEARNING_CONTEXT_CONFLICT/);
    expect((await save(1, { ...goal, goal_summary: 'Otra meta distinta' })).version).toBe(2);
    await expect(save(2, { ...goal, interested_skill_ids: [randomUUID()] })).rejects.toThrow(/INVALID_INTERESTS/);
  });
});

describe('cola del diagnóstico y desafíos', () => {
  beforeAll(async () => {
    db = await loadSchema();
    f = createFixtures(db);
  });

  it('no duplica un trabajo activo y entrega cada trabajo a un solo proceso', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const enqueue = () => f.one(`select enqueue_diagnostic_job('assignment', $1, null, null, $2, 'analista', 'key-1', 1, null, 'new_position', $3) as id`,
      [company.id, person.id, randomUUID()]);
    const first = await enqueue();
    expect(first.id).not.toBeNull();
    expect((await enqueue()).id).toBeNull();
    const claimed = await f.rows(`select id, status, locked_by from claim_diagnostic_job('worker-a', 30)`);
    expect(claimed).toEqual([{ id: first.id, status: 'running', locked_by: 'worker-a' }]);
    expect(await f.rows(`select id from claim_diagnostic_job('worker-b', 30)`)).toEqual([]);
  });

  it('guarda el avance de un desafío y rechaza una revisión vieja', async () => {
    const company = await f.company();
    const person = await f.user(company.id);
    const progress = JSON.stringify({ version: 1, state: {}, runs: 1, first_score: 80, best_score: 80 });
    const events = JSON.stringify([{ kind: 'answer', payload: { step: 1 } }]);
    const save = (revision) => f.one(`select * from save_challenge_progress($1, $2, 'excel-basico', $3, $4, $5)`, [person.id, company.id, revision, progress, events]);
    expect((await save(0)).revision).toBe(1);
    await expect(save(0)).rejects.toThrow(/CHALLENGE_CONFLICT/);
    expect((await save(1)).revision).toBe(2);
    expect((await f.one(`select count(*)::int as n from challenge_events where user_id = $1`, [person.id])).n).toBe(2);
  });
});
