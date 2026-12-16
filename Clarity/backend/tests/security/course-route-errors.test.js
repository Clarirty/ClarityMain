import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { default: app } = await import('../../app.js');
const { authAs, state } = await import('../helpers/fakes.js');

const COURSE_ID = '00000000-0000-4000-8000-0000000000c9';

// `routeHandler` aplicado a rutas reales: cada error de un servicio llega al cliente con su código y su mensaje,
// y un error interno nunca filtra su texto.
describe('gestión de cursos: cómo responde cada ruta a un error del servicio', () => {
  beforeEach(() => authAs.admin());

  it('un curso que no existe responde 404 con su código estable', async () => {
    state.tables.course_catalog = { data: null, error: null };
    const res = await request(app).get(`/api/courses/${COURSE_ID}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'El curso no está disponible para tu cuenta.', code: 'COURSE_NOT_FOUND' });
  });

  it('un fallo interno de la base responde 500 con un mensaje general y no filtra el detalle', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    state.tables.course_catalog = { data: null, error: Object.assign(new Error('password authentication failed for user "postgres_secreto"'), { code: 'XX000' }) };
    const res = await request(app).get(`/api/courses/${COURSE_ID}`);
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('No pudimos completar la operación. Intenta de nuevo.');
    expect(JSON.stringify(res.body)).not.toContain('secreto');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('un identificador que no es uuid responde 400 antes de tocar la base', async () => {
    const res = await request(app).get('/api/courses/no-es-uuid');
    expect(res.status).toBe(400);
  });
});
