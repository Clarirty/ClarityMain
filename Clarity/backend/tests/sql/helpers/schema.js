import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const SCHEMA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'db', 'schema');

/** Base en memoria creada con todos los archivos de db/schema, en orden, y los roles de Supabase. */
export async function loadSchema() {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role;');
  for (const file of readdirSync(SCHEMA_DIR).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(SCHEMA_DIR, file), 'utf8'));
  }
  return db;
}

/** Atajos para armar datos de prueba. Cada llamada crea filas nuevas con nombres únicos. */
export function createFixtures(db) {
  let counter = 0;
  const next = () => (counter += 1);
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];

  return {
    one,
    rows: async (sql, params) => (await db.query(sql, params)).rows,
    company: (fields = {}) => one(
      `insert into companies (workos_organization_id, name, course_creation_limit, admins_train)
       values ($1, $1, $2, $3) returning *`,
      [`org_${next()}`, fields.courseLimit ?? 10, fields.adminsTrain ?? false],
    ),
    user: (companyId, fields = {}) => one(
      `insert into users (email, company_id, role, status) values ($1, $2, $3, $4) returning *`,
      [`person${next()}@test.co`, companyId, fields.role ?? 'Usuario', fields.status ?? 'active'],
    ),
    skill: async (name = `Habilidad ${next()}`) => {
      const category = await one(`insert into skill_categories (name) values ($1) returning id`, [`Categoría ${next()}`]);
      const sub = await one(`insert into skill_subcategories (category_id, name) values ($1, 'General') returning id`, [category.id]);
      return one(`insert into skills (subcategory_id, name) values ($1, $2) returning *`, [sub.id, name]);
    },
    course: (fields = {}) => one(
      `insert into courses (title, status, visibility, owner_company_id, mandatory, unlisted, due_days)
       values ($1, $2, $3, $4, $5, $6, $7) returning *`,
      [`Curso ${next()}`, fields.status ?? 'published', fields.visibility ?? 'public', fields.owner ?? null,
        fields.mandatory ?? false, fields.unlisted ?? false, fields.dueDays ?? null],
    ),
  };
}
