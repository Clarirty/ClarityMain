import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, queriesOn, state } from '../helpers/fakes.js';

// Rutas de avance de cursos con una sesión de empleado simulada: el navegador pide y el servidor decide.
const enrollmentId = '33333333-3333-4333-8333-333333333333';
const USER = '55555555-5555-4555-8555-555555555555';
const COMPANY = '66666666-6666-4666-8666-666666666666';
const scope = () => ({ expected_user_id: USER, expected_company_id: COMPANY });
// El empleado de la sesión simulada, con ids reales (el alcance de aprendizaje exige UUID).
const employee = () => { authAs.employee(); state.identity = { ...state.identity, id: USER, company_id: COMPANY }; };
const longAgo = '2026-01-01T00:00:00.000Z';

const text = { id: 'b1', order: 1, type: 'rich_text', data: { text: '<p>Hola</p>' } };
const second = { id: 'b2', order: 2, type: 'rich_text', data: { text: '<p>Dos</p>' } };
const quiz = { id: 'q1', order: 3, type: 'quiz', data: { questions: [{ question: '¿Uno?', options: ['a', 'b'], correctIndex: 1 }] } };

let courseCounter = 0;
function enroll({ completions = [], blocks = [text, second, quiz], progress = { completed_block_ids: [], last_block_id: null }, status = 'in_progress' } = {}) {
  // Un curso distinto por prueba: la ruta guarda un minuto los bloques de cada curso y no deben mezclarse entre pruebas.
  courseCounter += 1;
  state.tables.learning_enrollments = { data: { id: enrollmentId, course_id: `curso-${courseCounter}`, status, created_at: longAgo, progress, learning_block_completions: completions }, error: null };
  state.tables.courses = { data: { content_blocks: blocks }, error: null };
  state.tables.learning_block_completions = { data: null, error: null };
  state.tables.learning_quiz_attempts = { data: [], error: null };
  state.tables['rpc:save_learning_progress'] = (args) => ({ data: { id: enrollmentId, status: args.p_complete ? 'completed' : 'in_progress', progress: args.p_progress }, error: null });
}
const lastProgress = () => state.rpcCalls.at(-1)?.args;
let counter = 0;
// Cuerpos distintos para que la idempotencia (2 s) no repita la respuesta anterior.
const post = (path, body = {}) => request(app).post(path).send({ ...scope(), nonce: (counter += 1), ...body });

describe('avance de cursos por HTTP con sesión de empleado', () => {
  it('completar un módulo lo registra en el servidor y devuelve el avance', async () => {
    employee();
    enroll();
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`, { next_block_id: 'b2' });
    expect(res.status).toBe(200);
    expect(res.body.progress).toEqual({ completed_block_ids: ['b1'], last_block_id: 'b2' });
    expect(queriesOn('learning_block_completions', 'upsert')).toHaveLength(1);
  });

  it('completar dos veces el mismo módulo seguidas (doble clic) registra una sola vez y la segunda respuesta es la repetida', async () => {
    employee();
    enroll();
    const path = `/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`;
    const body = { ...scope(), next_block_id: 'b2' };
    const first = await request(app).post(path).send(body);
    const second = await request(app).post(path).send(body);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
    expect(queriesOn('learning_block_completions', 'upsert')).toHaveLength(1);
    expect(state.rpcCalls).toHaveLength(1);
  });

  it('completar un módulo que el servidor ya tenía registrado no vuelve a escribir nada', async () => {
    employee();
    enroll({ completions: [{ block_id: 'b1', completed_at: longAgo }], progress: { completed_block_ids: ['b1'], last_block_id: 'b1' } });
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`);
    expect(res.status).toBe(200);
    expect(res.body.progress.completed_block_ids).toEqual(['b1']);
    expect(queriesOn('learning_block_completions', 'upsert')).toHaveLength(0);
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('el navegador no puede declarar avance: la ruta de posición ignora completed_block_ids', async () => {
    employee();
    enroll();
    const res = await request(app).patch(`/api/learning/enrollments/${enrollmentId}/progress`).send({ ...scope(), completed_block_ids: ['b1', 'b2', 'q1'], last_block_id: 'b1' });
    expect(res.status).toBe(200);
    expect(lastProgress().p_progress).toEqual({ completed_block_ids: [], last_block_id: 'b1' });
    expect(lastProgress().p_complete).toBe(false);
  });

  it('rechaza abrir o completar módulos futuros mediante la API', async () => {
    employee();
    enroll();
    const position = await request(app).patch(`/api/learning/enrollments/${enrollmentId}/progress`).send({ ...scope(), last_block_id: 'q1' });
    expect(position.status).toBe(409);
    expect(position.body.code).toBe('BLOCK_LOCKED');
    const completion = await post(`/api/learning/enrollments/${enrollmentId}/blocks/q1/complete`);
    expect(completion.status).toBe(409);
    expect(completion.body.code).toBe('BLOCK_LOCKED');
    expect(queriesOn('learning_block_completions', 'upsert')).toHaveLength(0);
  });

  it('un módulo recién abierto no se puede dar por completado antes del tiempo mínimo', async () => {
    employee();
    enroll({ completions: [{ block_id: 'b1', completed_at: new Date().toISOString() }], progress: { completed_block_ids: ['b1'], last_block_id: 'b1' } });
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/q1/complete`);
    expect(res.status).toBe(409); // el quiz exige aprobarse, no tiene tiempo
    expect(res.body.code).toBe('BLOCK_LOCKED');
    const fast = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b2/complete`);
    expect(fast.status).toBe(429);
    expect(fast.body.code).toBe('BLOCK_TOO_FAST');
  });

  it('calificar un quiz devuelve el resultado sin revelar la respuesta correcta', async () => {
    employee();
    enroll({ completions: [{ block_id: 'b1', completed_at: longAgo }, { block_id: 'b2', completed_at: longAgo }], progress: { completed_block_ids: ['b1', 'b2'], last_block_id: 'q1' } });
    const wrong = await post(`/api/learning/enrollments/${enrollmentId}/blocks/q1/quiz`, { answers: [0] });
    expect(wrong.status).toBe(200);
    expect(wrong.body).toEqual({ total: 1, passed: false, results: null });
    const right = await post(`/api/learning/enrollments/${enrollmentId}/blocks/q1/quiz`, { answers: [1] });
    expect(right.body).toMatchObject({ correct: 1, total: 1, percentage: 100, passed: true, results: [true] });
    expect(JSON.stringify(right.body)).not.toContain('correctIndex');
    // Cada intento se cuenta y se registra en una sola llamada a la base (función del 0030), no leyendo y luego insertando.
    const attempts = state.rpcCalls.filter(call => call.name === 'record_learning_quiz_attempt');
    expect(attempts.map(call => call.args.p_passed)).toEqual([false, true]);
    expect(queriesOn('learning_quiz_attempts', 'insert')).toHaveLength(0);
  });

  it('respuestas mal formadas se rechazan sin guardar nada', async () => {
    employee();
    enroll({ completions: [{ block_id: 'b1', completed_at: longAgo }, { block_id: 'b2', completed_at: longAgo }], progress: { completed_block_ids: ['b1', 'b2'], last_block_id: 'q1' } });
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/q1/quiz`, { answers: [7] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_QUIZ_ANSWERS');
    expect(state.rpcCalls.filter(call => call.name === 'record_learning_quiz_attempt')).toHaveLength(0);
  });

  it('si la cuenta o la empresa cambiaron en otra pestaña se rechaza antes de tocar nada', async () => {
    employee();
    enroll();
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`, { expected_company_id: 'otra-empresa' });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_SCOPE_CHANGED');
    expect(queriesOn('learning_block_completions', 'upsert')).toHaveLength(0);
  });

  it('un identificador de inscripción que no es uuid responde 400', async () => {
    employee();
    enroll();
    const res = await post('/api/learning/enrollments/no-es-uuid/blocks/b1/complete');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_ENROLLMENT_ID');
  });

  it('una inscripción que no es de esa persona responde que no existe', async () => {
    employee();
    state.tables.learning_enrollments = { data: null, error: null };
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ENROLLMENT_NOT_FOUND');
  });

  it('el curso que lee quien estudia llega sin las respuestas de los quizzes ni datos internos', async () => {
    employee();
    state.tables.course_catalog = { data: { id: 'c', title: 'Curso', status: 'published', content_blocks: [text, quiz], audience_company_ids: ['c1', 'otra'], created_by: 'autor', owner_company_id: 'c1' }, error: null };
    const res = await request(app).get('/api/learning/courses/44444444-4444-4444-8444-444444444444');
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('correctIndex');
    expect(serialized).not.toContain('"otra"');
    expect(res.body).not.toHaveProperty('created_by');
    expect(res.body.content_blocks[1].data.questions[0].question).toBe('¿Uno?');
  });

  it('un fallo de la base responde error sin filtrar el detalle', async () => {
    employee();
    state.tables.learning_enrollments = { data: null, error: { code: 'XX000', message: 'detalle interno' } };
    const res = await post(`/api/learning/enrollments/${enrollmentId}/blocks/b1/complete`);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });
});
