import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

// El tope corre DESPUÉS de autenticar y cuenta por persona (no por cookie): sin sesión no se llega a contar.
const asPerson = (userId) => {
  authAs.employee();
  state.auth = { ...state.auth, userId };
};
let counter = 0;
// Cuerpos distintos para que la idempotencia (2 s) no repita la respuesta anterior sin llegar a la ruta.
const createTicket = (cookie = 'clarity_session=a') => request(app).post('/api/tickets').set('Cookie', cookie).send({ title: `Ticket ${(counter += 1)}`, description: 'Algo no funciona' });
const saveContext = () => request(app).put('/api/learning/context').send({ nonce: (counter += 1) });

describe('escrituras que mandan correo: tope por persona y por hora', () => {
  it('la solicitud 21 en una hora recibe 429, y otra persona no se ve afectada', async () => {
    asPerson('user_a');
    for (let i = 0; i < 20; i += 1) expect((await createTicket()).status).not.toBe(429);
    expect((await createTicket()).status).toBe(429);
    asPerson('user_b');
    expect((await createTicket()).status).not.toBe(429);
  });

  it('renovar el token (la cookie cambia) no reinicia el tope', async () => {
    asPerson('user_renueva');
    for (let i = 0; i < 20; i += 1) await createTicket(`clarity_session=cookie-${i}`);
    // La cookie sellada se reescribe en cada renovación: con otra cookie sigue siendo la misma persona.
    expect((await createTicket('clarity_session=cookie-nueva')).status).toBe(429);
  });

  it('sin sesión se rechaza antes de contar nada', async () => {
    state.auth = null;
    for (let i = 0; i < 25; i += 1) expect((await createTicket()).status).toBe(401);
  });

  it('guardar el contexto de aprendizaje comparte el mismo tope y leer no cuenta', async () => {
    asPerson('user_contexto');
    for (let i = 0; i < 20; i += 1) expect((await saveContext()).status).not.toBe(429);
    expect((await saveContext()).status).toBe(429);
    expect((await request(app).get('/api/learning/context')).status).not.toBe(429);
  });

  it('el aviso de conflicto de cargo comparte el tope y se corta a la solicitud 21', async () => {
    asPerson('user_cargo');
    const notify = () => request(app).post('/api/auth/cargo-conflict/notify').send({ nonce: (counter += 1) });
    for (let i = 0; i < 20; i += 1) expect((await notify()).status).not.toBe(429);
    expect((await notify()).status).toBe(429);
  });
});
