import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const useLaboratorio = vi.hoisted(() => vi.fn());
vi.mock('./hooks/useLaboratorio', () => ({ useLaboratorio }));

import LaboratorioManagement from './LaboratorioManagement';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let container;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  useLaboratorio.mockReset();
});

it('abre la ficha de Developer en un panel lateral sobre la lista', async () => {
  const leaveToList = vi.fn();
  const ficha = {
    id: 'e1', jobTitle: 'Contador', status: 'approved', totalQuestions: 1, skillIds: ['s1'],
    user: { id: 'u1', full_name: 'Ana Pérez', email: 'ana@x.co' },
    versions: [{ id: 'e1', version: 1, createdAt: '2026-10-25', completedAt: null }],
  };
  useLaboratorio.mockReturnValue({
    activeTab: 'edit', examDraft: null, editingFicha: ficha, existingExams: [ficha], filteredExams: [ficha],
    taxonomyList: [], editableQuestions: [], listSearchQuery: '', setListSearchQuery: vi.fn(),
    companyFilter: '', setCompanyFilter: vi.fn(), handleOpenExamForEdit: vi.fn(), setActiveTab: vi.fn(),
    jobTitle: 'Contador', resolvedData: { skills: [{ id: 's1', skill: 'Excel' }] }, selectedSkillIds: ['s1'],
    targetContext: null, isLoadingTargetContext: false, isLoadingDetail: false, isGenerating: false,
    handleGenerateNextVersion: vi.fn(), handleOpenVersion: vi.fn(), handleDownloadReport: vi.fn(),
    setExamToDelete: vi.fn(), examToDelete: null, leaveToList,
  });
  await act(async () => root.render(<LaboratorioManagement />));
  expect(container.querySelector('.exam-card-item')).not.toBeNull();
  expect(container.textContent).not.toContain('Laboratorio: examen diagnóstico por cargo');
  const panel = document.querySelector('.slide-over-panel--xl');
  expect(panel.textContent).toContain('Historial de versiones');
  expect(panel.textContent).toContain('Habilidades incluidas en el diagnóstico');
  await act(async () => panel.querySelector('.slide-over-close').click());
  expect(leaveToList).toHaveBeenCalledOnce();
});
