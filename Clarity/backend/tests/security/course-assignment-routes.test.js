import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const service = vi.hoisted(() => ({
  listAssignable: vi.fn(async () => ({ courses: [], defaultDueDays: 30 })),
  assign: vi.fn(async () => ({ dueAt: '2030-02-01T00:00:00.000Z', results: [], summary: {} })),
}));
vi.mock('../../services/courseAssignmentService.js', () => ({ createCourseAssignmentService: () => service }));

const COURSE = '11111111-1111-4111-8111-111111111111';
const PERSON = '22222222-2222-4222-8222-222222222222';
const send = (method, path, body = {}) => request(app)[method](path).set('Idempotency-Key', randomUUID()).send(body);
const ENDPOINTS = [['get', '/api/company-profile/assignable-courses'], ['post', '/api/company-profile/assignments']];

beforeEach(() => { service.listAssignable.mockClear(); service.assign.mockClear(); });

describe('asignar cursos: solo el administrador de la empresa', () => {
  it.each(ENDPOINTS)('%s %s responde 401 sin sesión', async (method, path) => {
    state.auth = null;
    expect((await send(method, path)).status).toBe(401);
    expect(service.listAssignable).not.toHaveBeenCalled();
    expect(service.assign).not.toHaveBeenCalled();
  });

  it.each(ENDPOINTS)('%s %s responde 403 a un empleado, al equipo de Clarity y a un proveedor', async (method, path) => {
    for (const as of [authAs.employee, authAs.admin, authAs.provider]) {
      as();
      expect((await send(method, path)).status).toBe(403);
    }
    expect(service.listAssignable).not.toHaveBeenCalled();
    expect(service.assign).not.toHaveBeenCalled();
  });

  it('el administrador asigna y la empresa sale de su sesión: lo que mande en el cuerpo no la cambia', async () => {
    authAs.companyAdmin();
    const body = { courseId: COURSE, userIds: [PERSON], dueAt: '2030-02-01T00:00:00Z', company_id: 'otra-empresa' };
    const res = await send('post', '/api/company-profile/assignments', body);
    expect(res.status).toBe(200);
    expect(service.assign).toHaveBeenCalledTimes(1);
    const [actor, input] = service.assign.mock.calls[0];
    expect(actor.company_id).toBe('c1');
    expect(input).toEqual(body); // el servicio solo lee courseId, userIds y dueAt; la empresa es la del actor
  });

  it('el administrador consulta los cursos asignables', async () => {
    authAs.companyAdmin();
    const res = await send('get', '/api/company-profile/assignable-courses');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ courses: [], defaultDueDays: 30 });
    expect(service.listAssignable.mock.calls[0][0].company_id).toBe('c1');
  });

  it('un error con estado del servicio llega tal cual y uno interno no filtra detalles', async () => {
    authAs.companyAdmin();
    service.assign.mockRejectedValueOnce(Object.assign(new Error('Elige una fecha límite.'), { status: 400, code: 'DUE_DATE_REQUIRED' }));
    const bad = await send('post', '/api/company-profile/assignments', { courseId: COURSE, userIds: [PERSON] });
    expect([bad.status, bad.body.code]).toEqual([400, 'DUE_DATE_REQUIRED']);

    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    service.assign.mockRejectedValueOnce(new Error('postgres://secreto'));
    const boom = await send('post', '/api/company-profile/assignments', { courseId: COURSE, userIds: [PERSON] });
    expect(boom.status).toBe(500);
    expect(JSON.stringify(boom.body)).not.toContain('secreto');
    log.mockRestore();
  });
});
