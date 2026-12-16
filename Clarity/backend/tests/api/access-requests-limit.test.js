import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { state } from '../helpers/fakes.js';

vi.mock('../../services/accessRequestNotifier.js', () => ({ notifyAccessRequest: vi.fn(async () => undefined) }));
const { default: app } = await import('../../app.js');

// Cuerpos distintos para que la protección contra el doble clic (2 s) no repita la respuesta sin llegar al tope.
let counter = 0;
const post = () => request(app).post('/api/access-requests').send({
  name: 'Ana', role: 'RRHH', email: `ana${(counter += 1)}@empresa.co`, company: 'ACME', size: '1 a 50', country: 'Colombia', consent: true,
});

describe('POST /api/access-requests: tope por IP', () => {
  it('la sexta solicitud en una hora desde la misma IP recibe 429 con un mensaje en español', async () => {
    state.tables.access_requests = { data: [], error: null };
    for (let i = 0; i < 5; i += 1) expect((await post()).status).toBe(201);
    const blocked = await post();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/Intente de nuevo en un rato/);
  });
});
