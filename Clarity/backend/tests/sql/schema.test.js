import { beforeAll, describe, expect, it } from 'vitest';
import { loadSchema } from './helpers/schema.js';

const TABLES = [
  'companies', 'company_positions',
  'users', 'company_profiles', 'company_groups', 'company_group_members', 'company_roster', 'user_invitations', 'invitation_batches',
  'providers', 'provider_members',
  'skill_categories', 'skill_subcategories', 'skills', 'job_title_skills',
  'courses', 'course_audiences', 'course_skills', 'course_quizzes', 'course_quiz_questions', 'course_review_events',
  'course_recipients', 'course_company_access',
  'learning_enrollments', 'learning_block_completions', 'learning_quiz_attempts', 'learning_content_needs', 'learning_goals',
  'diagnostic_context_snapshots', 'diagnostic_banks', 'diagnostic_bank_variants', 'diagnostic_bank_questions',
  'diagnostic_generation_jobs', 'diagnostic_generation_runs', 'ai_quota_state', 'diagnostic_company_settings',
  'diagnostic_exams', 'diagnostic_exam_questions',
  'challenge_publications', 'challenge_publication_log', 'challenge_progress', 'challenge_events', 'challenge_assignments',
  'support_tickets', 'support_ticket_events',
  'request_log', 'audit_events', 'email_templates', 'access_requests',
];

let db;

const rows = async (sql, params) => (await db.query(sql, params)).rows;

async function companyWithPosition(name) {
  const [company] = await rows(`insert into companies (workos_organization_id, name) values ($1, $1) returning id`, [`org_${name}`]);
  const [position] = await rows(`insert into company_positions (company_id, name) values ($1, 'Analista') returning id`, [company.id]);
  return { companyId: company.id, positionId: position.id };
}

describe('esquema de la base (db/schema)', () => {
  beforeAll(async () => { db = await loadSchema(); });

  it('crea exactamente las tablas previstas, todas en public', async () => {
    const found = await rows(`select tablename from pg_tables where schemaname = 'public' order by 1`);
    expect(found.map((row) => row.tablename)).toEqual([...TABLES].sort());
  });

  it('activa RLS en todas las tablas y no da permisos a anon ni authenticated', async () => {
    const withoutRls = await rows(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
    expect(withoutRls).toEqual([]);
    const grants = await rows(`
      select table_name, grantee from information_schema.role_table_grants
       where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')`);
    expect(grants).toEqual([]);
  });

  it('solo service_role puede ejecutar las funciones', async () => {
    const functions = await rows(`
      select p.oid::regprocedure::text as name,
             has_function_privilege('anon', p.oid, 'execute') as anon,
             has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
             has_function_privilege('service_role', p.oid, 'execute') as service
        from pg_proc p where p.pronamespace = 'public'::regnamespace`);
    expect(functions.length).toBeGreaterThan(30);
    expect(functions.filter((fn) => fn.anon || fn.authenticated || !fn.service)).toEqual([]);
  });

  it('da al backend (service_role) acceso a todas las tablas', async () => {
    const denied = await rows(`
      select relname from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'
         and not has_table_privilege('service_role', oid, 'select, insert, update, delete')`);
    expect(denied).toEqual([]);
  });

  it('tiene un índice para cada llave foránea', async () => {
    const missing = await rows(`
      select c.conrelid::regclass::text as tabla, c.conname
        from pg_constraint c
       where c.contype = 'f' and c.connamespace = 'public'::regnamespace
         and not exists (
           select 1 from pg_index i
            where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
         )`);
    expect(missing).toEqual([]);
  });

  it('actualiza updated_at al modificar una fila', async () => {
    const [company] = await rows(`
      insert into companies (workos_organization_id, name, updated_at)
      values ('org_touch', 'Touch', now() - interval '1 day') returning id, updated_at`);
    const [after] = await rows(`update companies set name = 'Touch 2' where id = $1 returning updated_at`, [company.id]);
    expect(after.updated_at.getTime()).toBeGreaterThan(company.updated_at.getTime());
  });

  it('no deja asignar a una persona el cargo de otra empresa', async () => {
    const first = await companyWithPosition('a');
    const second = await companyWithPosition('b');
    await expect(db.query(
      `insert into users (email, company_id, position_id) values ('x@b.co', $1, $2)`,
      [second.companyId, first.positionId],
    )).rejects.toThrow(/foreign key/);
    await db.query(`insert into users (email, company_id, position_id) values ('y@b.co', $1, $2)`, [second.companyId, second.positionId]);
  });

  it('al borrar un cargo solo vacía el cargo de la persona', async () => {
    const { companyId, positionId } = await companyWithPosition('c');
    const [user] = await rows(`insert into users (email, company_id, position_id) values ('z@c.co', $1, $2) returning id`, [companyId, positionId]);
    await db.query(`delete from company_positions where id = $1`, [positionId]);
    const [row] = await rows(`select company_id, position_id from users where id = $1`, [user.id]);
    expect(row).toEqual({ company_id: companyId, position_id: null });
  });

  it('no deja modificar ni borrar eventos de auditoría', async () => {
    await db.query(`insert into audit_events (actor_type, subject_type, action) values ('system', 'job', 'job_started')`);
    await expect(db.query(`update audit_events set action = 'x'`)).rejects.toThrow(/AUDIT_EVENTS_APPEND_ONLY/);
    await expect(db.query(`delete from audit_events`)).rejects.toThrow(/AUDIT_EVENTS_APPEND_ONLY/);
  });
});
