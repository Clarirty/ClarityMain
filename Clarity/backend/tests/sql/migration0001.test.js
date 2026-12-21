import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFixtures, loadSchema } from './helpers/schema.js';

const MIGRATION = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'db', 'migrations', '0001_revision_final.sql'), 'utf8');

let db;
let f;

// El script 0001 se corre sobre el esquema base (y dos veces: es idempotente) y se comprueba cada restricción.
describe('db/migrations/0001_revision_final.sql', () => {
  beforeEach(async () => {
    db = await loadSchema();
    await db.exec(MIGRATION);
    await db.exec(MIGRATION);
    f = createFixtures(db);
  });

  it('PRV-01 · solo una versión abierta por curso', async () => {
    const parent = await f.one(`insert into courses (title, description, review_status) values ('A', 'd', 'approved') returning id`);
    const open = () => db.query(`insert into courses (title, description, review_status, parent_course_id) values ('B', 'd', 'draft', $1)`, [parent.id]);
    await open();
    await expect(open()).rejects.toThrow(/courses_one_open_version_key/);
  });

  it('DAT-14 · un ticket exige descripción', async () => {
    const company = await f.company();
    const user = await f.user(company.id);
    await expect(db.query(`insert into support_tickets (user_id, company_id, title) values ($1, $2, 't')`, [user.id, company.id])).rejects.toThrow(/description/);
  });

  it('DAT-10 · no se borra un cargo con personas, pero sí una empresa entera', async () => {
    const company = await f.company();
    const position = await f.one(`insert into company_positions (company_id, name) values ($1, 'Analista') returning id`, [company.id]);
    const user = await f.user(company.id);
    await db.query(`update users set position_id = $1 where id = $2`, [position.id, user.id]);
    await expect(db.query(`delete from company_positions where id = $1`, [position.id])).rejects.toThrow(/users_position_fkey/);
    await db.query(`delete from companies where id = $1`, [company.id]);
    expect((await f.one(`select count(*)::int n from company_positions`)).n).toBe(0);
  });

  describe('DAT-07 · examen diagnóstico', () => {
    const setup = async () => {
      const company = await f.company();
      const user = await f.user(company.id);
      const skill = await f.skill();
      const exam = await f.one(`insert into diagnostic_exams (user_id, job_title, status) values ($1, 'analista', 'approved') returning *`, [user.id]);
      const question = () => f.one(
        `insert into diagnostic_exam_questions (exam_id, skill_id, order_index, question_text, options, correct_index)
         values ($1, $2, 0, '¿?', '["a","b"]', 1) returning id`, [exam.id, skill.id]);
      return { company, user, exam, question: await question() };
    };

    it('el examen toma la empresa de la persona al crearse', async () => {
      const { company, exam } = await setup();
      expect(exam.company_id).toBe(company.id);
    });

    it('una respuesta correcta fuera del rango de opciones se rechaza', async () => {
      const { exam, question } = await setup();
      await expect(db.query(`update diagnostic_exam_questions set correct_index = 2 where id = $1`, [question.id])).rejects.toThrow(/correct_range_check/);
      expect(exam.status).toBe('approved');
    });

    it('submit_diagnostic_exam guarda el examen y las respuestas juntos, y no deja reenviar', async () => {
      const { user, exam, question } = await setup();
      const answers = JSON.stringify([{ question_id: question.id, answer_index: 1, is_correct: true }]);
      await db.query(`select submit_diagnostic_exam($1, $2, 1, 1, $3::jsonb)`, [exam.id, user.id, answers]);
      expect(await f.one(`select status, correct_count, worker_answer_index from diagnostic_exams e join diagnostic_exam_questions q on q.exam_id = e.id where e.id = $1`, [exam.id]))
        .toEqual({ status: 'completed', correct_count: 1, worker_answer_index: 1 });
      await expect(db.query(`select submit_diagnostic_exam($1, $2, 1, 1, $3::jsonb)`, [exam.id, user.id, answers])).rejects.toThrow(/ALREADY_SUBMITTED/);
    });

    it('si una respuesta es inválida, el examen no queda completado a medias', async () => {
      const { user, exam, question } = await setup();
      const bad = JSON.stringify([{ question_id: question.id, answer_index: 7, is_correct: false }]);
      await expect(db.query(`select submit_diagnostic_exam($1, $2, 0, 1, $3::jsonb)`, [exam.id, user.id, bad])).rejects.toThrow(/answer_range_check/);
      expect(await f.one(`select status, completed_at from diagnostic_exams where id = $1`, [exam.id])).toEqual({ status: 'approved', completed_at: null });
    });
  });

  it('DAT-06 · el cargo de job_title_skills va en minúsculas', async () => {
    await expect(db.query(`insert into job_title_skills (job_title, source) values ('Contador', 'manual')`)).rejects.toThrow(/job_title_skills_key_check/);
    await db.query(`insert into job_title_skills (job_title, source) values ('contador', 'manual')`);
  });

  describe('DAT-09 / ADV-13 · grupos', () => {
    const save = (companyId, groupId, name, userIds) =>
      f.one(`select save_company_group($1, $2, $3, $4) as r`, [companyId, groupId, name, userIds]).then((row) => row.r);

    it('crea y edita el grupo con sus miembros en una sola llamada', async () => {
      const company = await f.company();
      const [a, b] = [await f.user(company.id), await f.user(company.id)];
      const group = await save(company.id, null, 'RH', [a.id, b.id]);
      expect(group.added).toHaveLength(2);
      const edited = await save(company.id, group.id, 'RH2', [a.id]);
      expect(edited.added).toHaveLength(0);
      expect(await f.rows(`select user_id from company_group_members where group_id = $1`, [group.id])).toEqual([{ user_id: a.id }]);
    });

    it('rechaza personas de otra empresa y no deja un grupo vacío a medias', async () => {
      const [mine, other] = [await f.company(), await f.company()];
      const stranger = await f.user(other.id);
      await expect(save(mine.id, null, 'Otro', [stranger.id])).rejects.toThrow(/GROUP_INVALID_MEMBERS/);
      expect((await f.one(`select count(*)::int n from company_groups`)).n).toBe(0);
    });

    it('una escritura directa de un miembro de otra empresa también se rechaza', async () => {
      const [mine, other] = [await f.company(), await f.company()];
      const group = await save(mine.id, null, 'RH', []);
      const stranger = await f.user(other.id);
      await expect(db.query(`insert into company_group_members (group_id, user_id) values ($1, $2)`, [group.id, stranger.id])).rejects.toThrow(/GROUP_INVALID_MEMBERS/);
    });

    it('un nombre repetido (sin importar mayúsculas) sale como violación de unicidad', async () => {
      const company = await f.company();
      await save(company.id, null, 'RH', []);
      await expect(save(company.id, null, 'rh', [])).rejects.toThrow(/company_groups_company_name_key/);
    });
  });

  it('ADV-12 · anon y authenticated no leen las vistas; service_role sí', async () => {
    const privilege = (role) => f.one(`select has_table_privilege('${role}', 'public.course_catalog', 'select') as ok`).then((row) => row.ok);
    expect(await privilege('anon')).toBe(false);
    expect(await privilege('authenticated')).toBe(false);
    expect(await privilege('service_role')).toBe(true);
  });
});
