import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const useCompanyReport = vi.hoisted(() => vi.fn());
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('./report/useCompanyReport', () => ({ useCompanyReport }));
vi.mock('@/lib/apiRequest', () => ({ apiRequest }));
vi.mock('./DecisionRadar', () => ({ default: ({ rows, personName }) => <div data-testid="radar">{personName || 'Equipo'}: {rows.map(row => `${row.area} ${row.score}%`).join(', ')}</div> }));
vi.mock('./report/ManagementReport', () => ({ default: ({ report }) => <div data-testid="detail">Detalle de {report.people.length} personas</div> }));
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let container;

const teamReport = {
  threshold: 70,
  summary: { people: 2, assessed: 2, atRisk: { count: 1 } },
  courses: { overdue: 1 },
  areas: [{ name: 'Comunicación', current: 42, peopleBelow: 1 }, { name: 'Herramientas', current: 76, peopleBelow: 0 }, { name: 'Liderazgo', current: 82, peopleBelow: 0 }],
  competencies: [{ id: 's1', name: 'Escucha', area: 'Comunicación', subcategory: 'Escucha activa', current: 42 }],
  people: [
    { id: 'u1', name: 'Ana Pérez', cargo: 'Contadora', email: 'ana@x.co', overall: 50, gapsCount: 1, needsAttention: true, change: -5, courses: { overdue: 1 }, skillDetails: [{ id: 's1', name: 'Escucha', area: 'Comunicación', subcategory: 'Escucha activa', score: 50 }] },
    { id: 'u2', name: 'Luis Díaz', cargo: 'Analista', email: 'luis@x.co', overall: 85, gapsCount: 0, needsAttention: false, change: null, courses: { overdue: 0 }, skillDetails: [{ id: 's2', name: 'Excel', area: 'Herramientas', score: 85 }] },
  ],
};

const journey = {
  person: { id: 'u1', name: 'Ana Pérez', cargo: 'Contadora' },
  threshold: 70,
  activity: {
    courses: { total: 2, completed: 1, inProgress: 1, overdue: 0, items: [{ id: 'l2', title: 'Escribir correos', status: 'in_progress', overdue: false }, { id: 'l1', title: 'Escucha activa', status: 'completed', overdue: false }] },
    challenges: { assigned: 6, started: 2, completed: 1, averageFirst: 40, averageBest: 80, items: [] },
  },
  diagnostics: { count: 2, first: { date: '2026-01-01T00:00:00Z', overall: 45 }, latest: { date: '2026-05-01T00:00:00Z', overall: 50 }, change: 5 },
  competencies: [{ id: 's1', name: 'Escucha', area: 'Comunicación', before: 40, after: 55, change: 15, verdict: 'improved', worked: true, workedBetween: true, courses: ['Escucha activa'], challenges: [] }],
  summary: { worked: 1, measuredWorked: 1, improvedWorked: 1, declinedWorked: 0 },
};

const type = async (input, text) => act(async () => {
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const pick = async text => {
  await type(container.querySelector('input[type="search"]'), text);
  const option = [...document.querySelectorAll('[role="option"]')].find(item => item.textContent.includes(text));
  await act(async () => option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
};
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  useCompanyReport.mockReturnValue({ loading: false, error: null, retry: vi.fn(), report: teamReport });
  apiRequest.mockImplementation(async path => {
    if (path === '/company-profile/assignments/options') return {
      people: [{ id: 'u1', full_name: 'Ana Pérez', email: 'ana@x.co', cargo: 'Contadora', role: 'Usuario' }, { id: 'u2', full_name: 'Luis Díaz', email: 'luis@x.co', cargo: 'Analista', role: 'Usuario' }],
      groups: [{ id: 'g1', name: 'Recursos Humanos', member_ids: ['u1'] }],
    };
    if (path === '/learning-insights/people/u1/journey') return journey;
    throw new Error(`ruta inesperada ${path}`);
  });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); useCompanyReport.mockReset(); apiRequest.mockReset(); });

it('muestra el equipo y, al elegir una persona arriba, la compara y muestra su antes y después', async () => {
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await flush();
  expect(container.querySelector('[data-testid="radar"]').textContent).toContain('Equipo: Comunicación 42%');
  expect(container.querySelector('.admin-dashboard__priority-item').textContent).toContain('Escucha activa');
  // Pie de la lista, alineado con el del mapa.
  expect(container.querySelector('.admin-dashboard__priorities .admin-dashboard__legend').textContent).toMatch(/áreas? evaluadas?, de la más baja a la más alta/);
  expect(container.querySelector('input[type="search"]').placeholder).toBe('Todo el equipo');
  expect(container.querySelector('.admin-dashboard__clear')).toBeNull();
  // La lista de trabajadores de abajo ya no existe: se elige arriba.
  expect(container.querySelector('.admin-dashboard__people-list')).toBeNull();
  expect(container.querySelector('.person-journey')).toBeNull();

  await pick('Ana Pérez');
  await flush();
  expect(container.querySelector('[data-testid="radar"]').textContent).toContain('Ana Pérez: Comunicación 50%');
  expect(container.textContent).toContain('1 brecha');
  const panel = container.querySelector('.person-journey');
  expect(apiRequest).toHaveBeenCalledWith('/learning-insights/people/u1/journey', expect.any(Object));
  expect(panel.textContent).toContain('¿Se refleja lo que practica Ana Pérez?');
  expect(panel.textContent).toContain('1 de 2 completados');
  expect(panel.textContent).toContain('1 terminados de 6 asignados');
  expect(panel.textContent).toContain('Primer intento 40%');
  expect(panel.textContent).toContain('Mejoró en 1 de 1 competencia que practicó');
  expect(panel.textContent).toContain('Sí: mejoró tras practicar');
  // El informe sigue siendo el del equipo (la persona se compara contra él).
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: '' });

  await act(async () => container.querySelector('button[aria-label="Quitar Ana Pérez"]').click());
  expect(container.querySelector('[data-testid="radar"]').textContent).toContain('Equipo: Comunicación 42%');
  expect(container.querySelector('.person-journey')).toBeNull();
});

const openTab = label => act(async () => [...container.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === label).click());

it('un grupo pide el informe solo de sus integrantes; el Detallado no muestra filtros y ve a todo el equipo', async () => {
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await flush();
  await pick('Recursos Humanos');
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: 'g1' });
  expect(container.querySelector('.admin-dashboard__radar h3').textContent).toBe('Recursos Humanos');
  expect(container.querySelector('.person-journey')).toBeNull();

  await openTab('Detallado');
  await flush();
  // Detallado tiene sus propias búsquedas: sin barra de filtros y sin ningún filtro oculto aplicado.
  expect(container.querySelector('.admin-dashboard__filters')).toBeNull();
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: '' });
  expect(container.querySelector('[data-testid="detail"]').textContent).toBe('Detalle de 2 personas');
  expect(container.querySelector('[data-testid="radar"]')).toBeNull();

  // Al volver a Resumen, el filtro sigue como estaba.
  await openTab('Resumen');
  await flush();
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: 'g1' });
  expect(container.querySelectorAll('.multi-search__chip')).toHaveLength(1);
  // Elegir otra cosa reemplaza la anterior: se ve uno a la vez.
  await pick('Luis Díaz');
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: '' });
  expect(container.querySelectorAll('.multi-search__chip')).toHaveLength(1);
  await act(async () => container.querySelector('.admin-dashboard__clear').click());
  expect(useCompanyReport).toHaveBeenLastCalledWith({ person: '', cargo: '', area: '', group: '' });
  expect(container.querySelector('.multi-search__chip')).toBeNull();
});

it('muestra la falta de datos sin dibujar un resultado de cero para una persona pendiente', async () => {
  useCompanyReport.mockReturnValue({ loading: false, error: null, retry: vi.fn(), report: {
    threshold: 70,
    summary: { people: 2, assessed: 1, atRisk: { count: 0 } },
    courses: { overdue: 0 }, areas: [],
    people: [{ id: 'u2', name: 'Luis Díaz', cargo: 'Analista', overall: null, pending: true, gapsCount: 0, needsAttention: true, courses: { overdue: 0 }, skillDetails: [] }],
  } });
  apiRequest.mockImplementation(async path => {
    if (path === '/company-profile/assignments/options') return { people: [{ id: 'u2', full_name: 'Luis Díaz', email: 'luis@x.co', cargo: 'Analista', role: 'Usuario' }], groups: [] };
    if (path === '/learning-insights/people/u2/journey') return { ...journey, person: { id: 'u2', name: 'Luis Díaz' }, activity: { courses: { total: 0, completed: 0, inProgress: 0, overdue: 0, items: [] }, challenges: { assigned: 0, started: 0, completed: 0, averageFirst: null, averageBest: null, items: [] } }, diagnostics: { count: 0, first: null, latest: null, change: null }, competencies: [], summary: { worked: 0, measuredWorked: 0, improvedWorked: 0, declinedWorked: 0 } };
    throw new Error(`ruta inesperada ${path}`);
  });
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await flush();
  expect(container.textContent).toContain('Aparecerá cuando completen sus diagnósticos.');
  await pick('Luis Díaz');
  await flush();
  expect(container.textContent).toContain('Esta persona aún no tiene áreas evaluadas.');
  expect(container.querySelector('[data-testid="radar"]')).toBeNull();
  const panel = container.querySelector('.person-journey');
  expect(panel.textContent).toContain('Aún no tiene cursos asignados ni inscritos.');
  expect(panel.textContent).toContain('Aún no tiene desafíos.');
  expect(panel.textContent).toContain('Aún no completa su diagnóstico.');
  expect(panel.textContent).toContain('Aún no completó cursos ni desafíos');
});

it('si falla el antes y después, lo dice y deja reintentar sin romper el resto', async () => {
  let fail = true;
  apiRequest.mockImplementation(async path => {
    if (path === '/company-profile/assignments/options') return { people: [{ id: 'u1', full_name: 'Ana Pérez', email: 'ana@x.co', cargo: 'Contadora', role: 'Usuario' }], groups: [] };
    if (fail) throw new Error('Sin conexión');
    return journey;
  });
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await flush();
  await pick('Ana Pérez');
  await flush();
  expect(container.querySelector('.person-journey [role="alert"]').textContent).toContain('Sin conexión');
  expect(container.querySelector('[data-testid="radar"]').textContent).toContain('Ana Pérez');
  fail = false;
  await act(async () => [...container.querySelectorAll('.person-journey button')].find(button => button.textContent === 'Reintentar').click());
  await flush();
  expect(container.querySelector('.person-journey').textContent).toContain('Sí: mejoró tras practicar');
});

it('sin ningún diagnóstico muestra un solo aviso con el avance del equipo', async () => {
  useCompanyReport.mockReturnValue({ loading: false, error: null, retry: vi.fn(), report: { threshold: 70, summary: { people: 3, assessed: 0, atRisk: { count: 0 } }, courses: {}, areas: [], people: [] } });
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await flush();
  expect(container.textContent).toContain('Aún no hay diagnósticos');
  expect(container.textContent).toContain('Van 0 de 3');
  expect(container.querySelector('.admin-dashboard__filters')).toBeNull();
});
