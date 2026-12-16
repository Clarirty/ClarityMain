import { describe, expect, it, vi } from 'vitest';

const COURSES = [
  { id: 'c1', title: 'Propio', provider_id: 'p1', created_by: 'user_a', review_status: 'draft', status: 'draft', lesson_count: 3, content_blocks: [{ id: 1 }, { id: 2 }, { id: 3 }] },
  { id: 'c2', title: 'De otro profesor', provider_id: 'p1', created_by: 'user_b', review_status: 'draft', status: 'draft', lesson_count: 1, content_blocks: [{ id: 1 }] },
  { id: 'c3', title: 'De otra corporación', provider_id: 'p2', created_by: 'user_z', review_status: 'draft', status: 'draft', lesson_count: 0, content_blocks: [] },
];

// Base falsa: filtra por eq y devuelve solo las columnas pedidas, como la API real.
const reads = [];
function fakeFrom(table) {
  let rows = COURSES;
  let columns = '*';
  const pick = (row) => (columns === '*' ? row : Object.fromEntries(columns.split(',').filter((column) => column in row).map((column) => [column, row[column]])));
  const query = {
    select: (value) => { columns = value.replace(/\s/g, ''); reads.push({ table, columns }); return query; },
    eq: (column, value) => { rows = rows.filter((row) => row[column] === value); return query; },
    order: () => query,
    or: () => query,
    range: async (from, to) => ({ data: rows.slice(from, to + 1).map(pick), error: null }),
    maybeSingle: async () => ({ data: rows[0] ? pick(rows[0]) : null, error: null }),
    then: (resolve) => resolve({ data: rows.map(pick), error: null }),
  };
  return query;
}
vi.mock('../../config/supabase.js', () => ({ supabase: { from: (table) => fakeFrom(table) } }));
const { listProviderCourses, getProviderCourse } = await import('../../services/providerCourseService.js');
const { createCourseManagementService } = await import('../../services/courseManagementService.js');
const { COURSE_LIST_COLUMNS } = await import('../../services/courses/courseColumns.js');

const owner = { providerId: 'p1', providerRole: 'owner', lmsUserId: 'user_a' };
const instructor = { providerId: 'p1', providerRole: 'instructor', lmsUserId: 'user_a' };

describe('listas de cursos livianas', () => {
  it('las columnas de una lista no incluyen el contenido, sí cuántos bloques tiene', () => {
    expect(COURSE_LIST_COLUMNS.split(',')).not.toContain('content_blocks');
    expect(COURSE_LIST_COLUMNS.split(',')).toContain('lesson_count');
  });

  it('la lista del proveedor no trae el contenido, solo cuántos bloques', async () => {
    const list = await listProviderCourses(owner);
    expect(list.map((course) => course.id)).toEqual(['c1', 'c2']);
    expect(list.every((course) => !('content_blocks' in course))).toBe(true);
    expect(list.find((course) => course.id === 'c1').lesson_count).toBe(3);
  });

  it('un profesor solo lista los cursos que creó', async () => {
    expect((await listProviderCourses(instructor)).map((course) => course.id)).toEqual(['c1']);
  });

  it('la lista de gestión (Developer) lee la vista sin el contenido', async () => {
    reads.length = 0;
    const developer = { id: 'dev', role: 'Developer', company_id: null };
    const list = await createCourseManagementService({ from: (table) => fakeFrom(table) }).list(developer);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((course) => !('content_blocks' in course) && Number.isInteger(course.lesson_count))).toBe(true);
    expect(reads[0]).toMatchObject({ table: 'course_catalog' });
  });
});

describe('detalle de un curso del proveedor', () => {
  it('el dueño o el profesor autor reciben el contenido completo', async () => {
    expect((await getProviderCourse(owner, 'c1')).content_blocks).toHaveLength(3);
    expect((await getProviderCourse(instructor, 'c1')).content_blocks).toHaveLength(3);
  });

  it('un profesor no ve el curso de otro profesor, y nadie ve el de otra corporación (404, no 403)', async () => {
    await expect(getProviderCourse(instructor, 'c2')).rejects.toMatchObject({ status: 404 });
    await expect(getProviderCourse(owner, 'c3')).rejects.toMatchObject({ status: 404 });
    await expect(getProviderCourse(owner, 'no-existe')).rejects.toMatchObject({ status: 404 });
  });
});
