import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest }));
vi.mock('@/features/courses/components/CourseQuotaPanel', () => ({ default: ({ context }) => <div>Cursos propios de tu empresa: {context.quota.used} / {context.quota.limit}</div> }));
vi.mock('@/features/courses/components/CourseDuePolicyPanel', () => ({ default: ({ policy }) => <div>Plazo del examen: {policy.exam_days} días{'course_days' in policy ? ' (sobra el de cursos)' : ''}</div> }));
import CompanyLearningSettings from './CompanyLearningSettings';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let container;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  apiRequest.mockResolvedValue({ owned_courses: 0, course_creation_limit: 1, diagnostic_exam_due_days: 7 });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); apiRequest.mockReset(); });

it('muestra en Información de la empresa el cupo y los dos plazos operativos', async () => {
  await act(async () => root.render(<CompanyLearningSettings />));
  expect(container.textContent).toContain('Configuración de aprendizaje');
  expect(container.textContent).toContain('Cursos propios de tu empresa: 0 / 1');
  expect(container.textContent).toContain('Plazo del examen: 7 días');
  expect(container.textContent).not.toContain('sobra');
  expect(apiRequest).toHaveBeenCalledWith('/company-profile', expect.any(Object));
});
