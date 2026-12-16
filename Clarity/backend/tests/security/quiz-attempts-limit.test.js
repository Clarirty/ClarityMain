import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const ENROLLMENT = '55555555-5555-4555-8555-555555555555';
const asPerson = userId => {
  authAs.employee();
  state.auth = { ...state.auth, userId };
};
let counter = 0;
// Cuerpos distintos: así la idempotencia no repite la respuesta anterior sin llegar a la ruta.
const attempt = (block = 'q1') => request(app).post(`/api/learning/enrollments/${ENROLLMENT}/blocks/${block}/quiz`).send({ answers: [counter % 3, counter % 2], nonce: (counter += 1) });
const bursts = async (count, block) => (await Promise.all(Array.from({ length: count }, () => attempt(block)))).map(res => res.status);

// El servicio cuenta los intentos leyendo y luego insertando: peticiones simultáneas pueden verlo vacío a la vez.
// Este tope cuenta ANTES de entrar a la ruta (en un solo paso), así que una ráfaga queda acotada.
describe('tope de intentos de quiz por persona y evaluación, antes de la ruta', () => {
  it('una ráfaga de 100 peticiones simultáneas deja pasar solo unas pocas, el resto recibe 429', async () => {
    asPerson('quiz_a');
    const statuses = await bursts(100, 'q1');
    expect(statuses.filter(status => status !== 429).length).toBeLessThanOrEqual(8);
    expect(statuses.filter(status => status === 429).length).toBeGreaterThanOrEqual(92);
  });

  it('otra evaluación y otra persona no se ven afectadas', async () => {
    asPerson('quiz_b');
    await bursts(30, 'q1');
    expect((await attempt('q2')).status).not.toBe(429);
    asPerson('quiz_c');
    expect((await attempt('q1')).status).not.toBe(429);
  });

  it('el uso normal (unos pocos intentos) no se toca', async () => {
    asPerson('quiz_d');
    for (let i = 0; i < 5; i += 1) expect((await attempt('q1')).status).not.toBe(429);
  });
});
