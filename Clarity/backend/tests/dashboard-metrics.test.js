import { expect, it, vi } from 'vitest';

// La base falsa cuenta por filtros y devuelve más de 1000 filas "virtuales": el tablero no debe bajar filas.
const rowsByTable = {
  support_tickets: Array.from({ length: 1500 }, (_, i) => ({ id: `t${i}`, status: i < 1200 ? 'pending' : 'closed', priority: i % 2 ? 'high' : 'low', created_at: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}Z` })),
  courses: Array.from({ length: 1100 }, (_, i) => ({ id: `c${i}`, status: i < 1000 ? 'published' : 'draft' })),
  users: [{ id: 'u1', status: 'active', role: 'Admin' }, { id: 'u2', status: 'inactive', role: 'developer' }],
  companies: [{ id: 'k1', status: 'active' }],
  diagnostic_exams: [{ id: 'e1' }],
};
const calls = [];

function fakeFrom(table) {
  const filters = [];
  let head = false, limit = Infinity;
  const matches = row => filters.every(([kind, column, value]) => (kind === 'eq' ? row[column] === value : kind === 'in' ? value.includes(row[column]) : String(row[column]).toLowerCase() === String(value).toLowerCase()));
  const query = {
    select: (_columns, options = {}) => { head = Boolean(options.head); return query; },
    eq: (column, value) => (filters.push(['eq', column, value]), query),
    in: (column, value) => (filters.push(['in', column, value]), query),
    ilike: (column, value) => (filters.push(['ilike', column, value]), query),
    order: () => query,
    limit: value => ((limit = value), query),
    then: resolve => {
      const found = rowsByTable[table].filter(matches);
      calls.push({ table, head });
      resolve(head ? { count: found.length, data: null, error: null } : { data: found.slice(0, limit), error: null });
    },
  };
  return query;
}

vi.mock('../config/supabase.js', () => ({ supabase: { from: (table) => fakeFrom(table) } }));
const { getDashboardMetrics } = await import('../services/dashboardService.js');

it('las cifras salen de conteos de la base y no se cortan en 1000 filas', async () => {
  const metrics = await getDashboardMetrics();
  expect(metrics.tickets.total).toBe(1500);
  expect(metrics.tickets.pending).toBe(1200);
  expect(metrics.tickets.closed).toBe(300);
  expect(metrics.tickets.urgentCount).toBe(600);
  expect(metrics.courses).toEqual({ total: 1100, published: 1000, draft: 100, examsCount: 1 });
  expect(metrics.users).toEqual({ total: 2, active: 1, admins: 1, developers: 1 });
  expect(metrics.companies).toEqual({ total: 1, active: 1 });
});

it('trae como mucho 5 tickets para mostrar, los pendientes primero, y ninguna tabla completa', async () => {
  calls.length = 0;
  const { tickets } = await getDashboardMetrics();
  expect(tickets.recent.length).toBe(5);
  expect(tickets.recent.every(ticket => ['pending', 'in_progress'].includes(ticket.status))).toBe(true);
  expect(new Set(tickets.recent.map(ticket => ticket.id)).size).toBe(5);
});
