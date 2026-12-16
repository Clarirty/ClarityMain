import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const ticket = '22222222-2222-4222-8222-222222222222';
const asPerson = (userId) => {
  authAs.employee();
  state.auth = { ...state.auth, userId };
};
let counter = 0;
// Cuerpos distintos para que la idempotencia no repita la respuesta anterior sin llegar a la ruta.
const reply = () => request(app).post(`/api/tickets/${ticket}/activity`).send({ content: `Respuesta ${(counter += 1)}` });
const changeStatus = () => request(app).patch(`/api/tickets/${ticket}/status`).send({ status: counter % 2 ? 'resolved' : 'closed', nonce: (counter += 1) });

describe('respuestas y cambios de estado de tickets: tope de correo por persona y por hora', () => {
  it('la respuesta 61 en una hora recibe 429, y otra persona no se ve afectada', async () => {
    asPerson('soporte_a');
    for (let i = 0; i < 60; i += 1) expect((await reply()).status).not.toBe(429);
    expect((await reply()).status).toBe(429);
    asPerson('soporte_b');
    expect((await reply()).status).not.toBe(429);
  });

  it('responder y cambiar el estado comparten el mismo tope, y leer no cuenta', async () => {
    asPerson('soporte_c');
    for (let i = 0; i < 30; i += 1) await reply();
    for (let i = 0; i < 30; i += 1) await changeStatus();
    expect((await changeStatus()).status).toBe(429);
    expect((await request(app).get(`/api/tickets/${ticket}`)).status).not.toBe(429);
  });

  it('la cookie no cuenta: renovar el token no reinicia el tope', async () => {
    asPerson('soporte_d');
    for (let i = 0; i < 60; i += 1) await request(app).post(`/api/tickets/${ticket}/activity`).set('Cookie', `clarity_session=c${i}`).send({ content: `R ${(counter += 1)}` });
    const res = await request(app).post(`/api/tickets/${ticket}/activity`).set('Cookie', 'clarity_session=nueva').send({ content: 'otra' });
    expect(res.status).toBe(429);
  });
});
