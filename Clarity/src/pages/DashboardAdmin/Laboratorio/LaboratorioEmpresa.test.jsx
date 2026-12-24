import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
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

it('muestra la ficha como tarjeta y abre sus versiones y resultados en un panel lateral', async () => {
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
    if (path.endsWith('/e1')) return Promise.resolve({ exam: ficha.versions[1], person: { full_name: 'Ana Pérez' }, questions: [], result: { correct: 1, total: 2, percentage: 50, bySkill: [{ skill_id: 's1', skill_name: 'Excel', correct: 1, total: 2 }] } });
    return Promise.reject(new Error('Ruta inesperada'));
  });
  await act(async () => root.render(<MemoryRouter><LaboratorioEmpresa /></MemoryRouter>));
  expect(container.textContent).toContain('Ana Pérez');
  expect(container.textContent).toContain('Pendiente');
  await act(async () => container.querySelector('.company-lab__ficha button').click());
  const panel = document.querySelector('.slide-over-panel--lg');
  expect(panel.textContent).toContain('Competencias evaluadas');
  expect(panel.textContent).toContain('Esta versión no tiene respuestas');
  expect(panel.textContent).not.toContain('Descargar informe PDF');
  const first = [...panel.querySelectorAll('[role="tab"]')].find(button => button.textContent.startsWith('v1'));
  await act(async () => first.click());
  expect(request).toHaveBeenCalledWith('/company-profile/laboratory/versions/e1', expect.anything());
  expect(panel.textContent).toContain('Por reforzar: Excel.');
  expect(panel.textContent).toContain('Descargar informe PDF');
  await act(async () => [...panel.querySelectorAll('button')].find(button => button.textContent === 'Ver respuestas').click());
  expect(panel.textContent).toContain('Volver a la ficha');
});
