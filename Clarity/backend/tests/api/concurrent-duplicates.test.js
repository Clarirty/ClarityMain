import { beforeEach, describe, expect, it, vi } from 'vitest';
import { state } from '../helpers/fakes.js';
import { linkLmsUser } from '../../services/lmsSyncService.js';
import { createTaxonomyItem } from '../../services/taxonomyService.js';
import { syncCourseSkills } from '../../services/courses/courseRelations.js';

const DUPLICATE = { code: '23505', message: 'duplicate key value violates unique constraint' };
const hasOp = (record, name) => record.ops.some(([op]) => op === name);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('dos peticiones a la vez no dejan duplicados ni errores falsos', () => {
  it('linkLmsUser: si otra petición creó al usuario primero (23505), no lo trata como un fallo', async () => {
    state.tables.users = (record) => (hasOp(record, 'insert') ? { data: null, error: DUPLICATE } : { data: null, error: null });
    await linkLmsUser({ email: 'ana@client.test', fullName: 'Ana', workosUserId: 'u1', workosOrganizationId: 'org_1' });
    expect(console.error).not.toHaveBeenCalled();
  });

  it('linkLmsUser: un error distinto al insertar se registra y sube, para no dar la invitación por aceptada', async () => {
    state.tables.users = (record) => (hasOp(record, 'insert') ? { data: null, error: { code: '42501' } } : { data: null, error: null });
    await expect(linkLmsUser({ email: 'ana@client.test', fullName: 'Ana', workosUserId: 'u1', workosOrganizationId: 'org_1' })).rejects.toMatchObject({ code: '42501' });
    expect(console.error).toHaveBeenCalled();
  });

  it('crear una habilidad cuya categoría la creó otra petición a la vez reutiliza esa categoría', async () => {
    let categorySelects = 0;
    state.tables.skills = (record) => {
      if (hasOp(record, 'insert')) return { data: { id: 's1', skill: 'Liderazgo' }, error: null };
      return { data: [], error: null };
    };
    state.tables.skill_categories = (record) => {
      if (hasOp(record, 'insert')) return { data: null, error: DUPLICATE };
      categorySelects += 1;
      return { data: categorySelects === 1 ? null : { id: 'c1' }, error: null };
    };
    state.tables.skill_subcategories = (record) => (hasOp(record, 'insert') ? { data: { id: 'sub1' }, error: null } : { data: null, error: null });

    const created = await createTaxonomyItem({ skill: 'Liderazgo', category: 'Blandas', subcategory: 'Equipos' });
    expect(created.id).toBe('s1');
    expect(categorySelects).toBe(2);
  });

  it('crear una habilidad que otra petición creó a la vez responde 409 y no un error interno', async () => {
    state.tables.skills = (record) => (hasOp(record, 'insert') ? { data: null, error: DUPLICATE } : { data: [], error: null });
    state.tables.skill_categories = { data: { id: 'c1' }, error: null };
    state.tables.skill_subcategories = { data: { id: 'sub1' }, error: null };
    await expect(createTaxonomyItem({ skill: 'Liderazgo', category: 'Blandas', subcategory: 'Equipos' })).rejects.toMatchObject({ status: 409 });
  });

  it('syncCourseSkills: si otra petición ya asignó las mismas habilidades (23505), no falla', async () => {
    state.tables.course_skills = (record) => (hasOp(record, 'insert') ? { data: null, error: DUPLICATE } : { data: [], error: null });
    state.tables.skills = { data: [{ id: 'sk1', skill: 'Liderazgo' }], error: null };
    await expect(syncCourseSkills('course1', ['Liderazgo'])).resolves.toBeUndefined();
  });
});
