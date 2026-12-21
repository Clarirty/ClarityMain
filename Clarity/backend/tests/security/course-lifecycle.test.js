import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services/providerService.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    resolveProviderContext: async () => ({
      providerId: 'p1',
      providerStatus: 'active',
      organizationId: 'org_prov',
      providerRole: 'owner',
    }),
    resolveProviderTableAccess: async () => null,
  };
});

const { default: app } = await import('../../app.js');
const { authAs, hasFilter, hasIn, hasOp, queriesOn, state, updatedPayload } = await import('../helpers/fakes.js');

const COURSE_ID = '00000000-0000-4000-8000-0000000000c1';
const COURSE_BODY = { title: 'Liderazgo', description: 'Curso', status: 'published' };

const courseRow = (overrides = {}) => ({
  id: COURSE_ID,
  provider_id: null,
  review_status: null,
  created_by: 'u_prov',
  content_blocks: [{ type: 'text' }],
  ...overrides,
});

// Devuelve `row` para lecturas y `onWrite` para escrituras sobre `courses`.
const coursesTable = (row, onWrite = (record) => ({ data: row, error: null, record })) => (record) =>
  hasOp(record, 'update') || hasOp(record, 'delete') ? onWrite(record) : { data: row, error: null };

describe('H-12 el equipo de Clarity y los cursos de proveedores', () => {
  beforeEach(() => authAs.admin());

  it('no publica un curso de proveedor con PUT: el estado no se modifica', async () => {
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }));
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send(COURSE_BODY);
    expect(res.status).toBe(200);
    expect(updatedPayload('courses')).not.toHaveProperty('status');
  });

  it.each(['in_review', 'approved'])('Developer gestiona un curso de proveedor %s', async (reviewStatus) => {
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: reviewStatus }));
    state.tables.course_quizzes = { data: [], error: null };
    const put = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'Nuevo título' });
    const patch = await request(app).patch(`/api/courses/${COURSE_ID}/content`).send({ content_blocks: [] });
    const del = await request(app).delete(`/api/courses/${COURSE_ID}`);
    expect([put.status, patch.status, del.status]).toEqual([200, 200, 200]);
    expect(queriesOn('courses', 'update')).toHaveLength(2);
    // El borrado es una sola transacción en la base, sin filtro de revisión para Developer.
    expect(state.rpcCalls.filter((call) => call.name === 'delete_course_cascade')).toEqual([
      { name: 'delete_course_cascade', args: { p_course_id: COURSE_ID, p_provider_id: null, p_review_states: null } },
    ]);
  });

  it.each(['draft', 'rejected'])('sí edita y borra un curso de proveedor en %s', async (reviewStatus) => {
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: reviewStatus }));
    state.tables.course_quizzes = { data: [], error: null };
    const put = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'Nuevo título' });
    const del = await request(app).delete(`/api/courses/${COURSE_ID}`);
    expect([put.status, del.status]).toEqual([200, 200]);
  });

  it('un curso inexistente responde 404', async () => {
    state.tables.courses = state.tables.course_catalog = { data: null, error: null };
    expect((await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/courses/${COURSE_ID}`)).status).toBe(404);
  });
});

describe('H-13 la comprobación de estado va dentro de la propia escritura', () => {
  it('Developer no aplica el filtro de revisión de proveedor al editar', async () => {
    authAs.admin();
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }));
    await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x' });
    await request(app).patch(`/api/courses/${COURSE_ID}/content`).send({ content_blocks: [] });
    for (const query of queriesOn('courses', 'update')) {
      expect(hasIn(query, 'review_status', ['draft', 'rejected'])).toBe(false);
    }
    expect(queriesOn('courses', 'update')).toHaveLength(2);
  });

  it('si el curso desapareció entre la lectura y la escritura responde 404', async () => {
    authAs.admin();
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }), () => ({ data: null, error: null }));
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x' });
    expect(res.status).toBe(404);
  });

  describe('proveedor', () => {
    beforeEach(() => {
      authAs.provider();
      state.providerMemberships = [{ id: 'om_p' }];
    });

    it('editar, cambiar contenido y borrar exigen borrador o rechazado dentro de la escritura', async () => {
      state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }));
      state.tables.course_quizzes = { data: [], error: null };
      const put = await request(app).put('/api/provider/courses/c1').send({ title: 'x' });
      const patch = await request(app).patch('/api/provider/courses/c1/content').send({ content_blocks: [] });
      const del = await request(app).delete('/api/provider/courses/c1');
      expect([put.status, patch.status, del.status]).toEqual([200, 200, 200]);
      const writes = queriesOn('courses', 'update');
      expect(writes).toHaveLength(2);
      for (const query of writes) {
        expect(hasIn(query, 'review_status', ['draft', 'rejected'])).toBe(true);
        expect(hasFilter(query, 'provider_id', 'p1')).toBe(true);
      }
      // El borrado lleva el mismo alcance a la base, que lo comprueba al bloquear la fila.
      const [deletion] = state.rpcCalls.filter((call) => call.name === 'delete_course_cascade');
      expect(deletion.args).toEqual({ p_course_id: 'c1', p_provider_id: 'p1', p_review_states: ['draft', 'rejected'] });
    });

    it('si Clarity tomó el curso justo antes de borrarlo, responde 409 y no borra nada', async () => {
      state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }));
      state.tables['rpc:delete_course_cascade'] = { data: null, error: { message: 'COURSE_NOT_FOUND' } };
      const del = await request(app).delete('/api/provider/courses/c1');
      expect(del.status).toBe(409);
      expect(queriesOn('courses', 'delete')).toHaveLength(0);
    });

    it('si Clarity aprobó el curso justo antes de escribir, responde 409', async () => {
      state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }), () => ({ data: null, error: null }));
      const put = await request(app).put('/api/provider/courses/c1').send({ title: 'x' });
      const patch = await request(app).patch('/api/provider/courses/c1/content').send({ content_blocks: [] });
      expect([put.status, patch.status]).toEqual([409, 409]);
    });
  });
});

describe('H-14 quizzes y habilidades no se pierden en silencio', () => {
  const quizBlock = { type: 'quiz', title: 'Quiz', data: { questions: [{ question: '¿Qué?', options: ['a', 'b'], correctIndex: 1 }] } };

  beforeEach(() => {
    authAs.admin();
    state.tables.courses = state.tables.course_catalog = coursesTable(courseRow({ provider_id: 'p1', review_status: 'draft' }));
  });

  // Las pruebas se reemplazan en una sola transacción (replace_course_quizzes). Antes se
  // insertaban las nuevas antes de borrar las viejas y chocaban con el índice único (course_id, order_index).
  const quizCalls = () => state.rpcCalls.filter((call) => call.name === 'replace_course_quizzes');

  it('guarda las pruebas con un solo reemplazo atómico en la base, sin escrituras sueltas', async () => {
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x', content_blocks: [quizBlock] });
    expect(res.status).toBe(200);
    expect(quizCalls()).toEqual([{ name: 'replace_course_quizzes', args: { p_course_id: COURSE_ID, p_blocks: [quizBlock] } }]);
    for (const table of ['course_quizzes', 'course_quiz_questions']) {
      expect(state.queries.filter((query) => query.table === table)).toHaveLength(0);
    }
  });

  it('si no se pueden guardar las pruebas, responde error (la base conserva las anteriores)', async () => {
    state.tables['rpc:replace_course_quizzes'] = { data: null, error: { message: 'fallo al guardar' } };
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x', content_blocks: [quizBlock] });
    expect(res.status).toBe(500);
  });

  it('un curso que se queda sin pruebas también las reemplaza (se borran las que tenía)', async () => {
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x', content_blocks: [{ type: 'rich_text', data: { text: 'hola' } }] });
    expect(res.status).toBe(200);
    expect(quizCalls()[0].args.p_blocks).toEqual([{ type: 'rich_text', data: { text: 'hola' } }]);
  });

  it('editar sin tocar el contenido no reemplaza las pruebas', async () => {
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x' });
    expect(res.status).toBe(200);
    expect(quizCalls()).toHaveLength(0);
  });

  it('las habilidades se sincronizan por diferencia: quita las que sobran y agrega las nuevas', async () => {
    state.tables.skills = { data: [{ id: 's_new', skill: 'Liderazgo' }], error: null };
    state.tables.course_skills = (record) => (hasOp(record, 'select') && !hasOp(record, 'insert') ? { data: [{ skill_id: 's_old' }], error: null } : { data: null, error: null });
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x', competencies: ['Liderazgo'] });
    expect(res.status).toBe(200);
    const deletes = queriesOn('course_skills', 'delete');
    expect(deletes).toHaveLength(1);
    expect(hasIn(deletes[0], 'skill_id', ['s_old'])).toBe(true);
    const insert = queriesOn('course_skills', 'insert')[0].ops.find(([name]) => name === 'insert')[1][0];
    expect(insert).toEqual([{ course_id: COURSE_ID, skill_id: 's_new' }]);
  });

  it('si no puede leer las habilidades actuales responde error y no borra nada', async () => {
    state.tables.course_skills = { data: null, error: { message: 'fallo de lectura' } };
    const res = await request(app).put(`/api/courses/${COURSE_ID}`).send({ title: 'x', competencies: ['Liderazgo'] });
    expect(res.status).toBe(500);
    expect(queriesOn('course_skills', 'delete')).toHaveLength(0);
  });


  it('borrar un curso es una sola transacción en la base: si falla, responde error y no hay borrados sueltos', async () => {
    state.tables['rpc:delete_course_cascade'] = { data: null, error: { message: 'fallo' } };
    const res = await request(app).delete(`/api/courses/${COURSE_ID}`);
    expect(res.status).toBe(500);
    for (const table of ['courses', 'course_quizzes', 'course_quiz_questions', 'course_skills']) {
      expect(queriesOn(table, 'delete')).toHaveLength(0);
    }
  });

  it('al borrar informa cuántas inscripciones se fueron con el curso', async () => {
    state.tables['rpc:delete_course_cascade'] = { data: { enrollments: 4, reopened_needs: 1 }, error: null };
    const res = await request(app).delete(`/api/courses/${COURSE_ID}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ removedEnrollments: 4, reopenedNeeds: 1 });
  });
});

describe('Revisión: quien tomó el curso es el único que puede decidirlo, dentro de la propia escritura', () => {
  const inReview = { id: COURSE_ID, title: 'Curso', review_status: 'in_review', review_claimed_by: null, provider_id: 'p1', created_by: null };

  beforeEach(() => authAs.admin());

  it('la decisión solo se aplica si nadie tomó la revisión o la tomó quien decide', async () => {
    state.tables.courses = state.tables.course_catalog = coursesTable(inReview);
    const res = await request(app).patch(`/api/courses/${COURSE_ID}/review`).send({ decision: 'approved' });
    expect(res.status).toBe(200);
    const [query] = queriesOn('courses', 'update');
    const claimFilter = query.ops.find(([name]) => name === 'or');
    expect(claimFilter?.[1][0]).toBe('review_claimed_by.is.null,review_claimed_by.eq.u_dev');
    expect(hasFilter(query, 'review_status', 'in_review')).toBe(true);
  });

  it('si otra persona la tomó entre la lectura y la escritura responde 409', async () => {
    state.tables.courses = state.tables.course_catalog = coursesTable(inReview, () => ({ data: null, error: null }));
    const res = await request(app).patch(`/api/courses/${COURSE_ID}/review`).send({ decision: 'approved' });
    expect(res.status).toBe(409);
  });

  it('un identificador de revisor con caracteres raros no se interpola en el filtro', async () => {
    state.identity = { ...state.identity, id: 'u_dev,review_claimed_by.neq.x' };
    state.tables.courses = state.tables.course_catalog = coursesTable(inReview);
    await request(app).patch(`/api/courses/${COURSE_ID}/review`).send({ decision: 'approved' });
    const [query] = queriesOn('courses', 'update');
    expect(query.ops.some(([name]) => name === 'or')).toBe(false);
    expect(query.ops.some(([name, args]) => name === 'is' && args[0] === 'review_claimed_by' && args[1] === null)).toBe(true);
  });
});
