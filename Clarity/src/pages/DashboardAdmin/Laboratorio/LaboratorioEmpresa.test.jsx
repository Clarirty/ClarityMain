import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LaboratorioEmpresa from './LaboratorioEmpresa';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest: request }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  request.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it('reutiliza la tarjeta de Developer y abre el historial detallado en un panel lateral', async () => {
  const ficha = {
    id: 'e2', jobTitle: 'Contador', status: 'approved', totalQuestions: 2, skillIds: ['s1'],
    skills: [{ id: 's1', skill: 'Excel', description: 'Hojas de cálculo', categoryName: 'Técnicas' }],
    user: { id: 'u1', full_name: 'Ana Pérez', email: 'ana@x.co', companies: { name: 'Claro' } },
    versions: [
      { id: 'e2', version: 2, status: 'approved', createdAt: '2026-10-25', completedAt: null },
      { id: 'e1', version: 1, status: 'approved', createdAt: '2026-09-25', completedAt: '2026-10-01', correct: 1, total: 2, percentage: 50 },
    ],
  };
  request.mockImplementation(path => {
    if (path === '/company-profile/laboratory') return Promise.resolve({ fichas: [ficha] });
    if (path.includes('/context')) return Promise.resolve({ worker: { full_name: 'Ana Pérez', company_name: 'Claro' }, personalContext: null, companyContext: null });
    if (path.endsWith('/e1')) return Promise.resolve({ exam: ficha.versions[1], person: { full_name: 'Ana Pérez' }, questions: [], result: { correct: 1, total: 2, percentage: 50, bySkill: [] } });
    return Promise.reject(new Error('Ruta inesperada'));
  });
  await act(async () => root.render(<LaboratorioEmpresa />));
  expect(container.textContent).toContain('2 preguntas');
  expect(container.textContent).toContain('1 habilidad');
  await act(async () => container.querySelector('.exam-card-item button').click());
  const panel = document.querySelector('.slide-over-panel--xl');
  expect(panel).not.toBeNull();
  expect(panel.textContent).toContain('Historial de versiones');
  expect(panel.textContent).toContain('Versión 2');
  expect(panel.textContent).toContain('Versión 1');
  expect(panel.textContent).toContain('Habilidades incluidas en el diagnóstico');
  expect(panel.textContent).not.toContain('Nueva versión con IA');
  const previous = [...panel.querySelectorAll('button')].find(button => button.textContent === 'Ver respuestas');
  await act(async () => previous.click());
  expect(panel.textContent).toContain('Volver a la ficha');
  expect(request).toHaveBeenCalledWith('/company-profile/laboratory/versions/e1');
});
