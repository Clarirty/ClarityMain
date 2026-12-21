import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

// El almacenamiento no existe en las pruebas: se entrega un enlace firmado de mentira.
vi.mock('../../services/ticketAttachments.js', async (importOriginal) => ({
  ...(await importOriginal()),
  readTicketAttachment: vi.fn(async () => 'https://storage.test/firmado'),
}));

import app from '../../app.js';
import { authAs, state } from '../helpers/fakes.js';

const TICKET = '00000000-0000-4000-8000-00000000a001';
const tickets = Array.from({ length: 5 }, (_, i) => ({ id: `00000000-0000-4000-8000-00000000b00${i}`, user_id: 'u_emp', company_id: 'c1', title: `t${i}` }));

describe('GET /api/tickets: paginación opcional', () => {
  const list = (query = '') => request(app).get(`/api/tickets${query}`);

  it('sin parámetros devuelve la lista completa, como antes', async () => {
    authAs.employee();
    state.tables.support_tickets = { data: tickets, error: null };
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
    expect(res.headers['x-total-count']).toBeUndefined();
  });

  it('con limit y offset devuelve esa página y el total en X-Total-Count', async () => {
    authAs.employee();
    state.tables.support_tickets = { data: tickets, error: null };
    const res = await list('?limit=2&offset=3');
    expect(res.status).toBe(200);
    expect(res.body.map((t) => t.title)).toEqual(['t3', 't4']);
    expect(res.headers['x-total-count']).toBe('5');
  });

  it.each(['?limit=0', '?limit=501', '?limit=abc', '?offset=-1', '?limit=1.5'])('%s se rechaza con 400', async (query) => {
    authAs.employee();
    state.tables.support_tickets = { data: tickets, error: null };
    const res = await list(query);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/entero/);
  });
});

describe('GET /api/tickets/:id: no expone la ruta interna del adjunto', () => {
  it('sin adjunto no trae attachment_path', async () => {
    authAs.employee();
    state.tables.support_tickets = { data: { id: TICKET, user_id: 'u_emp', company_id: 'c1', attachment_path: null }, error: null };
    const res = await request(app).get(`/api/tickets/${TICKET}`);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('attachment_path');
  });

  it('con adjunto tampoco: solo el enlace', async () => {
    authAs.employee();
    state.tables.support_tickets = { data: { id: TICKET, user_id: 'u_emp', company_id: 'c1', attachment_path: 'u_emp/captura.png' }, error: null };
    const res = await request(app).get(`/api/tickets/${TICKET}`);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('attachment_path');
    expect(res.body.attachment_url).toBe('https://storage.test/firmado');
  });
});

describe('GET /api/courses: paginación opcional', () => {
  const rows = Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, title: `Curso ${i}`, status: 'published', lesson_count: 1 }));

  it('sin parámetros devuelve todo y con limit y offset una página con el total', async () => {
    authAs.admin();
    state.tables.course_catalog = { data: rows, error: null };
    const all = await request(app).get('/api/courses');
    expect(all.status).toBe(200);
    expect(all.body).toHaveLength(4);
    const page = await request(app).get('/api/courses?limit=2&offset=1');
    expect(page.status).toBe(200);
    expect(page.body.map((course) => course.id)).toEqual(['c1', 'c2']);
    expect(page.headers['x-total-count']).toBe('4');
  });

  it('un límite fuera de rango responde 400', async () => {
    authAs.admin();
    state.tables.course_catalog = { data: rows, error: null };
    expect((await request(app).get('/api/courses?limit=1000')).status).toBe(400);
  });
});
