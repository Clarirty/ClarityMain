import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest }));
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/feedback';
import EquipoManagement from './EquipoManagement';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let container;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  apiRequest.mockResolvedValue({ members: [
    { id: 'u1', name: 'Ana Pérez', email: 'ana@x.co', cargo: 'Contadora', role: 'Usuario', status: 'active', courses: { completed: 0, total: 1, active: 1, overdue: 1 }, diagnostic: { pending: false, score: 45 }, gaps: [{ id: 's1', name: 'Escucha', score: 45 }], needsAttention: true },
    { id: 'u2', name: 'Luis Díaz', email: 'luis@x.co', cargo: 'Analista', role: 'Usuario', status: 'active', courses: { completed: 1, total: 1, active: 0, overdue: 0 }, diagnostic: { pending: false, score: 85 }, gaps: [], needsAttention: false },
  ] });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); apiRequest.mockReset(); });

it('Equipo solo tiene Personas y Grupos: el análisis vive en Resumen', async () => {
  await act(async () => root.render(<MemoryRouter><ToastProvider><EquipoManagement /></ToastProvider></MemoryRouter>));
  expect(container.querySelector('[aria-label="Directorio y prioridades"]')).not.toBeNull();
  await act(async () => [...container.querySelectorAll('.team-management__filters button')].find(button => button.textContent.includes('Requieren atención')).click());
  expect(container.querySelectorAll('.team-member')).toHaveLength(1);
  expect(container.textContent).toContain('Ana Pérez');
  expect([...container.querySelectorAll('.team-management__views button')].map(button => button.textContent)).toEqual(['Personas', 'Grupos']);
});

it('la vista Grupos crea un grupo con personas del equipo', async () => {
  apiRequest.mockImplementation(async (path, options) => {
    if (path === '/company-profile/team') return { members: [
      { id: 'u1', name: 'Ana Pérez', email: 'ana@x.co', cargo: 'Contadora', role: 'Usuario', status: 'active', courses: { completed: 0, total: 0, active: 0, overdue: 0 }, diagnostic: { pending: false, score: null }, gaps: [], needsAttention: false },
    ] };
    if (path === '/company-profile/positions') return { positions: [] };
    if (path === '/company-profile/groups' && !options?.method) return { groups: [] };
    if (path === '/company-profile/groups' && options.method === 'POST') return { id: 'g1', name: options.body.name, member_ids: options.body.userIds };
    throw new Error(`ruta inesperada ${path}`);
  });
  await act(async () => root.render(<MemoryRouter initialEntries={['/admin/equipo?vista=grupos']}><ToastProvider><EquipoManagement /></ToastProvider></MemoryRouter>));
  await act(async () => { await Promise.resolve(); });
  expect(container.textContent).toContain('Aún no tienes grupos');
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent.includes('Nuevo grupo')).click());
  const name = document.querySelector('#group-name');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name, 'Recursos Humanos');
    name.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const search = document.querySelector('.team-groups__form input[type="search"]');
  await act(async () => {
    search.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, 'ana');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const option = [...document.querySelectorAll('[role="option"]')].find(item => item.textContent.includes('Ana Pérez'));
  await act(async () => option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
  await act(async () => document.querySelector('.team-groups__form').requestSubmit());
  expect(apiRequest).toHaveBeenCalledWith('/company-profile/groups', { method: 'POST', body: { name: 'Recursos Humanos', userIds: ['u1'] } });
  expect(container.textContent).toContain('Recursos Humanos');
  expect(container.textContent).toContain('1 persona');
});

it('muestra la racha de cada persona y, al abrirla, su calendario', async () => {
  const team = [
    { id: 'u1', name: 'Ana Pérez', email: 'ana@x.co', cargo: 'Contadora', role: 'Usuario', status: 'active', courses: { completed: 0, total: 0, active: 0, overdue: 0 }, diagnostic: { pending: false, score: 80 }, gaps: [], needsAttention: false },
    { id: 'u2', name: 'Luis Díaz', email: 'luis@x.co', cargo: 'Analista', role: 'Usuario', status: 'active', courses: { completed: 0, total: 0, active: 0, overdue: 0 }, diagnostic: { pending: false, score: 80 }, gaps: [], needsAttention: false },
  ];
  apiRequest.mockImplementation(async (path) => {
    if (path === '/company-profile/team') return { members: team };
    if (path === '/company-profile/positions') return { positions: [] };
    if (path === '/streak/team') return { today: '2026-12-02', members: [
      { user_id: 'u1', current: 4, longest: 6, practiced_today: true, gold_today: true, at_risk: false, last_day: '2026-12-02' },
      { user_id: 'u2', current: 2, longest: 2, practiced_today: false, gold_today: false, at_risk: true, last_day: '2026-12-01' },
    ] };
    if (path === '/streak/team/u1') return { today: '2026-12-02', current: 4, longest: 6, practiced_today: true, gold_today: true, at_risk: false, days: ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'], gold_days: ['2026-12-02'], week: [] };
    throw new Error(`ruta inesperada ${path}`);
  });
  await act(async () => root.render(<MemoryRouter><ToastProvider><EquipoManagement /></ToastProvider></MemoryRouter>));
  const rows = [...container.querySelectorAll('.team-member')];
  expect(rows[0].querySelector('.team-member__streak').textContent).toBe('4 días. Día dorado hoy');
  expect(rows[1].querySelector('.team-member__streak').textContent).toBe('2 días. Aún no practica hoy');
  await act(async () => rows[0].click());
  await act(async () => { await Promise.resolve(); });
  const card = document.querySelector('.member-streak');
  expect(card.textContent).toContain('4 días seguidos');
  expect(card.textContent).toContain('mejor racha: 6 días');
  expect(card.textContent).toContain('Diciembre de 2026');
  expect(card.textContent).toContain('2 días con práctica · 1 dorado');
  expect(apiRequest).toHaveBeenCalledWith('/streak/team/u1', expect.objectContaining({ signal: expect.anything() }));
});

it('la tabla se ordena al tocar los encabezados y el panel muestra primero lo que hay que reforzar', async () => {
  const person = (id, name, score, current, gaps = []) => ({ id, name, email: `${id}@x.co`, cargo: 'Analista', role: 'Usuario', status: 'active', courses: { completed: 0, total: 1, active: 1, overdue: 0 }, diagnostic: { pending: score === null, score }, gaps, needsAttention: gaps.length > 0 });
  apiRequest.mockImplementation(async (path) => {
    if (path === '/company-profile/team') return { members: [person('u1', 'Bea', 60, 1, [{ id: 's1', name: 'Escucha', score: 40 }]), person('u2', 'Ana', 90, 5), person('u3', 'Carla', null, 3)] };
    if (path === '/company-profile/positions') return { positions: [] };
    if (path === '/streak/team') return { today: '2026-12-02', members: [
      { user_id: 'u1', current: 1, longest: 1, practiced_today: true, gold_today: false, at_risk: false, last_day: '2026-12-02' },
      { user_id: 'u2', current: 5, longest: 5, practiced_today: true, gold_today: false, at_risk: false, last_day: '2026-12-02' },
      { user_id: 'u3', current: 3, longest: 3, practiced_today: false, gold_today: false, at_risk: true, last_day: '2026-12-01' },
    ] };
    if (path === '/streak/team/u1') return { today: '2026-12-02', current: 1, longest: 1, practiced_today: true, gold_today: false, at_risk: false, days: ['2026-12-02'], gold_days: [], week: [] };
    throw new Error(`ruta inesperada ${path}`);
  });
  await act(async () => root.render(<MemoryRouter><ToastProvider><EquipoManagement /></ToastProvider></MemoryRouter>));
  const names = () => [...container.querySelectorAll('tbody .team-member strong')].filter(node => node.closest('.team-member__identity')).map(node => node.textContent);
  const header = label => [...container.querySelectorAll('thead th')].find(th => th.textContent === label);
  expect([...container.querySelectorAll('thead th')].map(th => th.textContent)).toEqual(['Persona', 'Cargo', 'Cursos', 'Diagnóstico', 'Racha', 'Estado']);
  expect(names()).toEqual(['Bea', 'Ana', 'Carla']);

  await act(async () => header('Diagnóstico').querySelector('button').click());
  expect(header('Diagnóstico').getAttribute('aria-sort')).toBe('descending');
  expect(names()).toEqual(['Ana', 'Bea', 'Carla']); // sin resultado, al final
  await act(async () => header('Diagnóstico').querySelector('button').click());
  expect(header('Diagnóstico').getAttribute('aria-sort')).toBe('ascending');
  expect(names()).toEqual(['Bea', 'Ana', 'Carla']);

  await act(async () => header('Racha').querySelector('button').click());
  expect(names()).toEqual(['Ana', 'Carla', 'Bea']);
  expect(header('Diagnóstico').getAttribute('aria-sort')).toBe('none');
  await act(async () => header('Persona').querySelector('button').click());
  expect(names()).toEqual(['Ana', 'Bea', 'Carla']);

  const bea = [...container.querySelectorAll('tbody tr')].find(row => row.textContent.includes('Bea'));
  await act(async () => bea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  await act(async () => { await Promise.resolve(); });
  const titles = [...document.querySelectorAll('.team-profile h3')].map(node => node.textContent);
  expect(titles.indexOf('Competencias a reforzar')).toBeLessThan(titles.indexOf('Racha de práctica'));
});
