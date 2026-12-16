import test from 'node:test';
import assert from 'node:assert/strict';
import { createTicketService } from '../services/ticketService.js';

/** Base en memoria con el mínimo del cliente de Supabase que usa el servicio. */
function fakeDb(seed = {}) {
  const tables = { support_tickets: [], support_ticket_events: [], ...seed };
  const files = new Map();
  let counter = 0;
  const calls = { or: [] };
  const from = table => {
    const state = { filters: [], op: 'select', payload: null, single: false };
    const matches = row => state.filters.every(([column, value]) => row[column] === value);
    const run = () => {
      const rows = tables[table];
      if (state.op === 'insert') {
        const inserted = state.payload.map(item => ({ id: `${table}-${++counter}`, created_at: new Date(1_700_000_000_000 + counter * 1000).toISOString(), ...item }));
        rows.push(...inserted);
        return { data: state.single ? inserted[0] : inserted, error: null };
      }
      if (state.op === 'update') {
        const changed = rows.filter(matches).map(row => Object.assign(row, state.payload));
        return { data: state.single ? changed[0] : changed, error: null };
      }
      if (state.op === 'delete') {
        tables[table] = rows.filter(row => !matches(row));
        if (table === 'support_tickets') tables.support_ticket_events = tables.support_ticket_events.filter(activity => tables.support_tickets.some(ticket => ticket.id === activity.ticket_id));
        return { data: null, error: null };
      }
      const found = rows.filter(matches).map(row => (table === 'support_tickets'
        ? { ...row, users: row.users ?? { full_name: 'Ana', email: 'ana@acme.test' }, companies: { name: 'Acme' }, ticket_activity: tables.support_ticket_events.filter(activity => activity.ticket_id === row.id) }
        : row));
      return { data: state.single ? (found[0] ?? null) : found, error: null };
    };
    const query = {
      select: () => query,
      insert: payload => { state.op = 'insert'; state.payload = payload; return query; },
      update: payload => { state.op = 'update'; state.payload = payload; return query; },
      delete: () => { state.op = 'delete'; return query; },
      eq: (column, value) => { state.filters.push([column, value]); return query; },
      or: expression => { calls.or.push(expression); return query; },
      order: () => query,
      single: () => { state.single = true; return query; },
      maybeSingle: () => { state.single = true; return query; },
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };
    return query;
  };
  return { tables, calls, files, from, storage: { from: () => ({
    upload: async (path, bytes) => { files.set(path, Buffer.from(bytes)); return { error: null }; },
    download: async path => ({ data: new Blob([files.get(path)]), error: files.has(path) ? null : { message: 'No existe' } }),
    remove: async paths => { paths.forEach(path => files.delete(path)); return { error: null }; },
  }) } };
}

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5B8AAAAASUVORK5CYII=';

const team = { id: 'dev', role: 'Developer', company_id: null, full_name: 'Equipo' };
const admin = { id: 'ana', role: 'Admin', company_id: 'acme', full_name: 'Ana' };
const otherAdmin = { id: 'otra', role: 'Admin', company_id: 'beta', full_name: 'Otra' };
const colleague = { id: 'luis', role: 'Admin', company_id: 'acme', full_name: 'Luis' };

function setup(overrides = {}) {
  const db = fakeDb({ support_tickets: [{ id: 't1', user_id: 'ana', company_id: 'acme', title: 'Cupo', description: 'Necesito más', status: 'resolved', priority: 'medium', category: 'support', ...overrides }] });
  const events = [];
  const service = createTicketService(db, { notify: async event => { events.push(event); } });
  return { db, events, service };
}

test('el autor del ticket y del comentario es siempre quien tiene la sesión, nunca un id del navegador', async () => {
  const { service, db } = setup();
  const ticket = await service.create(admin, { title: 'Algo falla', description: 'Detalle', user_id: 'intruso', company_id: 'beta' });
  assert.equal(ticket.user_id, 'ana');
  assert.equal(ticket.company_id, 'acme');
  const activity = await service.addActivity(admin, 't1', { content: 'Gracias', user_id: 'intruso' });
  assert.equal(db.tables.support_ticket_events.find(item => item.id === activity.id).user_id, 'ana');
});

test('un administrador ve los tickets de su empresa y no los de otra', async () => {
  const { service } = setup();
  assert.equal((await service.get(colleague, 't1')).id, 't1');
  await assert.rejects(service.get(otherAdmin, 't1'), { status: 404 });
  await assert.rejects(service.addActivity(otherAdmin, 't1', { content: 'hola' }), { status: 404 });
  await assert.rejects(service.setStatus(otherAdmin, 't1', 'closed'), { status: 404 });
});

test('el listado se filtra por empresa para el administrador y no se filtra para el equipo', async () => {
  const { service, db } = setup();
  await service.list(admin);
  assert.deepEqual(db.calls.or, ['user_id.eq.ana,company_id.eq.acme']);
  await service.list(team);
  assert.equal(db.calls.or.length, 1);
});

test('el administrador puede cerrar un ticket completado y queda registrado', async () => {
  const { service, db } = setup();
  const closed = await service.setStatus(admin, 't1', 'closed');
  assert.equal(closed.status, 'closed');
  assert.match(db.tables.support_ticket_events.at(-1).content, /Cerrado/);
});

test('el administrador no puede reabrir cambiando el estado, pero sí comentando', async () => {
  const { service, events } = setup();
  await assert.rejects(service.setStatus(admin, 't1', 'in_progress'), { code: 'STATUS_FORBIDDEN' });
  const reply = await service.addActivity(admin, 't1', { content: 'Sigue sin funcionar' });
  assert.equal(reply.ticket_status, 'pending');
  assert.deepEqual(events.map(event => event.kind), ['customer_reply']);
  assert.equal(events[0].authorName, 'Ana');
});

test('un ticket cerrado ya no admite comentarios de la empresa, pero el equipo puede reabrirlo', async () => {
  const { service } = setup({ status: 'closed' });
  await assert.rejects(service.addActivity(admin, 't1', { content: 'hola' }), { code: 'TICKET_CLOSED' });
  // Cerrar de nuevo un ticket ya cerrado es inofensivo (devuelve el mismo); reabrirlo solo lo hace el equipo.
  assert.equal((await service.setStatus(admin, 't1', 'closed')).status, 'closed');
  await assert.rejects(service.setStatus(admin, 't1', 'in_progress'), { code: 'STATUS_FORBIDDEN' });
  const reopened = await service.setStatus(team, 't1', 'in_progress');
  assert.equal(reopened.status, 'in_progress');
});

test('cuando el equipo responde, el ticket pasa a en progreso y se avisa a quien lo abrió', async () => {
  const { service, events } = setup({ status: 'pending' });
  const reply = await service.addActivity(team, 't1', { content: 'Lo estamos revisando' });
  assert.equal(reply.ticket_status, 'in_progress');
  assert.deepEqual(events.map(event => [event.kind, event.message]), [['team_update', 'Lo estamos revisando']]);
});

test('el equipo marca el ticket como completado y quien lo abrió recibe el aviso con ese estado', async () => {
  const { service, events } = setup({ status: 'in_progress' });
  await service.setStatus(team, 't1', 'resolved');
  assert.equal(events[0].kind, 'team_update');
  assert.equal(events[0].ticket.status, 'resolved');
});

test('un correo caído no impide guardar el comentario', async t => {
  t.mock.method(console, 'error', () => {});
  const db = fakeDb({ support_tickets: [{ id: 't1', user_id: 'ana', company_id: 'acme', title: 'Cupo', status: 'pending' }] });
  const service = createTicketService(db, { notify: async () => { throw new Error('Resend caído'); } });
  const reply = await service.addActivity(admin, 't1', { content: 'Hola' });
  assert.ok(reply.id);
});

test('solo el equipo elimina tickets y su actividad se va con ellos', async () => {
  const { service, db } = setup();
  await service.addActivity(admin, 't1', { content: 'Hola' });
  await assert.rejects(service.remove(admin, 't1'), { status: 403 });
  await service.remove(team, 't1');
  assert.equal(db.tables.support_tickets.length, 0);
  assert.equal(db.tables.support_ticket_events.length, 0);
});

test('valida título, categoría y prioridad, y acepta las categorías antiguas del formulario', async () => {
  const { service } = setup();
  await assert.rejects(service.create(admin, { title: '   ' }), { code: 'INVALID_TICKET' });
  await assert.rejects(service.create(admin, { title: 'x', category: 'inventada' }), { code: 'INVALID_TICKET' });
  await assert.rejects(service.create(admin, { title: 'x', priority: 'ya' }), { code: 'INVALID_TICKET' });
  assert.equal((await service.create(admin, { title: 'Falla', category: 'bug' })).category, 'technical');
});

test('crear un ticket avisa al equipo y quien no tiene cuenta lista no puede usar soporte', async () => {
  const { service, events } = setup();
  await service.create(admin, { title: 'Nuevo' });
  assert.equal(events[0].kind, 'created');
  await assert.rejects(service.list({ role: 'Admin', company_id: 'acme' }), { status: 403 });
});

test('una captura se conserva en el ticket y la ve también otro administrador de la empresa', async () => {
  const { service, db } = setup();
  const created = await service.create(admin, { title: 'Con captura', description: 'Detalle', attachment_url: image });
  assert.equal(created.attachment_url, image);
  assert.equal((await service.get(colleague, created.id)).attachment_url, image);
  assert.match(db.tables.support_tickets.at(-1).attachment_path, /^tickets\/[\w-]+\.png$/);
  assert.equal(db.tables.support_tickets.at(-1).attachment_url, undefined);
  await assert.rejects(service.get(otherAdmin, created.id), { status: 404 });
});

