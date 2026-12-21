import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { state } from '../helpers/fakes.js';

vi.mock('../../services/accessRequestNotifier.js', () => ({ notifyAccessRequest: vi.fn(async () => undefined) }));
const { default: app } = await import('../../app.js');

describe('POST /api/access-requests: los envíos inválidos no gastan el cupo por hora', () => {
  it('seis formularios incompletos no bloquean el siguiente envío válido', async () => {
    state.tables.access_requests = { data: [], error: null };
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app).post('/api/access-requests').send({ name: `Ana ${i}` });
      expect(res.status).toBe(400);
    }
    const ok = await request(app).post('/api/access-requests').send({
      name: 'Ana', role: 'RRHH', email: 'ana@empresa.co', company: 'ACME', size: '1 a 50', country: 'Colombia', consent: true,
    });
    expect(ok.status).toBe(201);
  });
});
