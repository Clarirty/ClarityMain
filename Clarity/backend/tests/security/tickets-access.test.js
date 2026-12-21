import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs, hasFilter, insertedPayload, queriesOn, state } from '../helpers/fakes.js';

const OWN_TICKET = { id: '00000000-0000-4000-8000-00000000a001', user_id: 'u_emp', company_id: 'c1' };
const COWORKER_TICKET = { id: '00000000-0000-4000-8000-00000000a002', user_id: 'u_other', company_id: 'c1' };
const FOREIGN_TICKET = { id: '00000000-0000-4000-8000-00000000a003', user_id: 'u_x', company_id: 'c2' };

const setTicket = (ticket) => {
  state.tables.support_tickets = { data: ticket, error: null };
};

describe('H-04 listado de tickets según el rol', () => {
  it('el empleado solo lista los suyos', async () => {
    authAs.employee();
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(200);
    const [query] = queriesOn('support_tickets', 'select');
    expect(hasFilter(query, 'user_id', 'u_emp')).toBe(true);
  });

  it('el admin de empresa lista los de su empresa', async () => {
    authAs.companyAdmin();
    await request(app).get('/api/tickets');
    const [query] = queriesOn('support_tickets', 'select');
    expect(query.ops.some(([name, args]) => name === 'or' && args[0].includes('company_id.eq.c1') && args[0].includes('user_id.eq.u_adm'))).toBe(true);
  });

  it('el equipo de Clarity lista todos', async () => {
    authAs.admin();
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(200);
    const [query] = queriesOn('support_tickets', 'select');
    expect(hasFilter(query, 'user_id', 'u_dev')).toBe(false);
    expect(query.ops.some(([name, args]) => name === 'eq' && ['user_id', 'company_id'].includes(args[0]))).toBe(false);
  });

  it('una cuenta sin fila en el LMS no ve tickets', async () => {
    authAs.employee();
    state.identity = { ...state.identity, id: null };
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(403);
  });
});

describe('H-04 detalle de un ticket', () => {
  it('el empleado ve el suyo y no el de un compañero ni el de otra empresa', async () => {
    authAs.employee();
    setTicket(OWN_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a001')).status).toBe(200);
    setTicket(COWORKER_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a002')).status).toBe(404);
    setTicket(FOREIGN_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a003')).status).toBe(404);
  });

  it('el admin de empresa ve los de su empresa y no los de otra', async () => {
    authAs.companyAdmin();
    setTicket(COWORKER_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a002')).status).toBe(200);
    setTicket(FOREIGN_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a003')).status).toBe(404);
  });

  it('el equipo de Clarity ve cualquiera', async () => {
    authAs.admin();
    setTicket(FOREIGN_TICKET);
    expect((await request(app).get('/api/tickets/00000000-0000-4000-8000-00000000a003')).status).toBe(200);
  });
});

describe('H-04 creación de tickets', () => {
  const body = { title: 'No carga el curso', description: 'Se queda en blanco', priority: 'high', category: 'support' };

  it('el empleado crea un ticket: autor y empresa salen de la sesión, no del cuerpo', async () => {
    authAs.employee();
    const res = await request(app)
      .post('/api/tickets')
      .send({ ...body, user_id: 'u_victim', company_id: '00000000-0000-4000-8000-0000000000c2', status: 'resolved' });
    expect(res.status).toBe(201);
    expect(insertedPayload('support_tickets')).toMatchObject({ user_id: 'u_emp', company_id: 'c1', status: 'pending', title: body.title });
  });

  it('el admin de empresa tampoco puede elegir otra empresa', async () => {
    authAs.companyAdmin();
    await request(app).post('/api/tickets').send({ ...body, company_id: '00000000-0000-4000-8000-0000000000c2' });
    expect(insertedPayload('support_tickets')).toMatchObject({ user_id: 'u_adm', company_id: 'c1' });
  });

  it('el equipo de Clarity sí elige la empresa afectada', async () => {
    authAs.admin();
    const company = '00000000-0000-4000-8000-0000000000c9';
    state.tables.companies = { data: { id: company }, error: null };
    const res = await request(app).post('/api/tickets').send({ ...body, company_id: company });
    expect(res.status).toBe(201);
    expect(insertedPayload('support_tickets')).toMatchObject({ user_id: 'u_dev', company_id: company });
  });

  it.each([
    ['sin título', { ...body, title: '' }],
    ['sin descripción', { ...body, description: undefined }],
    ['con título enorme', { ...body, title: 'x'.repeat(500) }],
    ['con adjunto que no es imagen ni URL', { ...body, attachment_url: 'javascript:alert(1)' }],
  ])('rechaza un ticket %s', async (_label, payload) => {
    authAs.employee();
    const res = await request(app).post('/api/tickets').send(payload);
    expect(res.status).toBe(400);
    expect(insertedPayload('support_tickets')).toBeNull();
  });

  it('guarda una captura en el almacenamiento privado y la asocia al ticket', async () => {
    authAs.employee();
    const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5B8AAAAASUVORK5CYII=';
    const res = await request(app).post('/api/tickets').send({ ...body, attachment_url: image });
    expect(res.status).toBe(201);
    expect(insertedPayload('support_tickets').attachment_path).toMatch(/^tickets\/[\w-]+\.png$/);
    expect(insertedPayload('support_tickets').attachment_url).toBeUndefined();
    expect(state.storageFiles.size).toBe(1);
  });

  it.each([
    ['una URL de otro sitio (rastreo de IP)', 'https://sitio-malo.example/pixel.png'],
    ['el mismo sitio pero fuera del almacenamiento público', 'http://localhost:54321/rest/v1/users'],
    ['un archivo público de otro bucket del mismo proyecto', 'http://localhost:54321/storage/v1/object/public/otro-bucket/a.png'],
    ['una carpeta de imágenes que no es la de tickets', 'http://localhost:54321/storage/v1/object/public/course-images/providers/p1/a.png'],
    ['una imagen de la carpeta pública de tickets', 'http://localhost:54321/storage/v1/object/public/course-images/tickets/a.png'],
    ['un GIF que el bucket privado no admite', 'data:image/gif;base64,R0lGODlh'],
    ['un sitio que solo se parece al del proyecto', 'http://localhost:54321.sitio-malo.example/storage/v1/object/public/a.png'],
    ['una imagen en base64 mayor a 5 MB', `data:image/png;base64,${'A'.repeat(7_200_000)}`],
  ])('rechaza un adjunto que es %s', async (_label, attachment_url) => {
    authAs.employee();
    const res = await request(app).post('/api/tickets').send({ ...body, attachment_url });
    expect(res.status).toBe(400);
    expect(insertedPayload('support_tickets')).toBeNull();
  });
});

describe('H-04 acciones solo del equipo de Clarity', () => {
  it.each(['employee', 'companyAdmin'])('%s no puede cambiar el estado ni borrar', async (actor) => {
    authAs[actor]();
    setTicket(OWN_TICKET);
    const patch = await request(app).patch('/api/tickets/00000000-0000-4000-8000-00000000a001/status').send({ status: 'resolved' });
    const del = await request(app).delete('/api/tickets/00000000-0000-4000-8000-00000000a001');
    expect([patch.status, del.status]).toEqual([403, 403]);
    expect(queriesOn('support_tickets', 'delete')).toHaveLength(0);
    expect(queriesOn('support_tickets', 'update')).toHaveLength(0);
  });

  it('el equipo de Clarity cambia el estado y borra', async () => {
    authAs.admin();
    setTicket(FOREIGN_TICKET);
    expect((await request(app).patch('/api/tickets/00000000-0000-4000-8000-00000000a003/status').send({ status: 'resolved' })).status).toBe(200);
    expect((await request(app).delete('/api/tickets/00000000-0000-4000-8000-00000000a003')).status).toBe(200);
  });

  it('rechaza un estado inválido', async () => {
    authAs.admin();
    const res = await request(app).patch('/api/tickets/00000000-0000-4000-8000-00000000a003/status').send({ status: 'inventado' });
    expect(res.status).toBe(400);
  });
});

describe('H-04 mensajes dentro de un ticket', () => {
  it('el empleado responde en su ticket y el autor sale de la sesión', async () => {
    authAs.employee();
    setTicket(OWN_TICKET);
    const res = await request(app).post('/api/tickets/00000000-0000-4000-8000-00000000a001/activity').send({ content: 'Sigue fallando', user_id: 'u_victim', type: 'note' });
    expect(res.status).toBe(201);
    expect(insertedPayload('support_ticket_events')).toMatchObject({ ticket_id: '00000000-0000-4000-8000-00000000a001', user_id: 'u_emp', type: 'message' });
  });

  it('no puede escribir en el ticket de otra persona', async () => {
    authAs.employee();
    setTicket(COWORKER_TICKET);
    const res = await request(app).post('/api/tickets/00000000-0000-4000-8000-00000000a002/activity').send({ content: 'hola' });
    expect(res.status).toBe(404);
    expect(insertedPayload('support_ticket_events')).toBeNull();
  });
});

describe('H-05 listados de usuarios y empresas', () => {
  it.each(['/api/users', '/api/users/companies', '/api/users/roles'])('%s no es accesible para empleados ni admins de empresa', async (path) => {
    authAs.employee();
    const asEmployee = await request(app).get(path);
    authAs.companyAdmin();
    const asAdmin = await request(app).get(path);
    expect([asEmployee.status, asAdmin.status]).toEqual([403, 403]);
  });

  it.each(['/api/users', '/api/users/companies', '/api/users/roles'])('%s sigue disponible para el equipo de Clarity', async (path) => {
    authAs.admin();
    state.tables.users = { data: [], error: null };
    state.tables.companies = { data: [], error: null };
    const res = await request(app).get(path);
    expect(res.status).toBe(200);
  });
});
