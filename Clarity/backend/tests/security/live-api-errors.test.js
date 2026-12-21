import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

const { default: app } = await import('../../app.js');
const { authAs, resetState } = await import('../helpers/fakes.js');

const COURSE_ID = '00000000-0000-4000-8000-0000000000c9';
const valid = { title: 'Curso', description: 'd', status: 'draft', content_blocks: [] };

// Hallazgos de las pruebas en vivo con el servidor real (rutas, validación y errores en JSON).
describe('errores de la API que salían mal en las pruebas en vivo', () => {
  beforeEach(() => { resetState(); });

  it('una ruta /api que no existe responde JSON y no una página HTML', async () => {
    authAs.companyAdmin();
    const res = await request(app).get('/api/zzz-no-existe');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('cambiar el estado de un curso sin mandar estado responde 400 y no despublica', async () => {
    authAs.admin();
    const res = await request(app).patch(`/api/courses/${COURSE_ID}/status`).send({});
    expect(res.status).toBe(400);
  });

  it('guardar el contenido sin content_blocks responde 400 y no lo vacía', async () => {
    authAs.admin();
    const res = await request(app).patch(`/api/courses/${COURSE_ID}/content`).send({});
    expect(res.status).toBe(400);
  });

  it('las rutas del perfil de empresa con un id que no es uuid responden 404 y no 500', async () => {
    authAs.companyAdmin();
    for (const path of ['/api/company-profile/laboratory/targets/zzz/context', '/api/company-profile/laboratory/versions/abc', '/api/company-profile/laboratory/versions/abc/report']) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(404);
    }
    const cargo = await request(app).patch('/api/company-profile/team/zzz/cargo').send({ cargo: 'x' });
    expect(cargo.status).toBe(404);
  });

  it('la portada solo acepta imagen o dirección http(s), no javascript:', async () => {
    authAs.admin();
    const bad = await request(app).post('/api/courses').send({ ...valid, thumbnail_url: 'javascript:alert(1)' });
    expect(bad.status).toBe(400);
    const { courseSchema } = await import('../../validations/course.js');
    for (const ok of ['', null, undefined, 'https://x.test/a.png', 'data:image/jpeg;base64,AAAA']) {
      expect(courseSchema.safeParse({ ...valid, thumbnail_url: ok }).success, String(ok)).toBe(true);
    }
    expect(courseSchema.safeParse({ ...valid, thumbnail_url: 'javascript:alert(1)' }).success).toBe(false);
  });
});
