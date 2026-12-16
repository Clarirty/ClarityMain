import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';

const enrollment = '11111111-1111-4111-8111-111111111111';

describe('rutas de avance de cursos: exigen sesión', () => {
  it.each([
    ['patch', `/api/learning/enrollments/${enrollment}/progress`],
    ['post', `/api/learning/enrollments/${enrollment}/blocks/b1/complete`],
    ['post', `/api/learning/enrollments/${enrollment}/blocks/q1/quiz`],
  ])('%s %s sin sesión responde 401', async (method, path) => {
    const res = await request(app)[method](path).send({ answers: [0], last_block_id: 'b1' });
    expect(res.status).toBe(401);
  });

  // Que el navegador ya no pueda declarar avance se prueba con sesión en learning-progress-http.test.js.
});
