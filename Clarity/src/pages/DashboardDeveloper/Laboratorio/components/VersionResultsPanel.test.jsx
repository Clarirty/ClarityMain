import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { VersionResultsPanel } from '@/features/laboratory/components/VersionResultsPanel';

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
});

it('presenta un resumen sobrio y mantiene accesibles las respuestas y el desglose', async () => {
  const detail = {
    exam: { id: 'e1', version: 2, completedAt: '2026-10-25' },
    person: { full_name: 'Ana Pérez' },
    result: { correct: 1, total: 2, percentage: 50, bySkill: [{ skill_id: 's1', skill_name: 'Excel', correct: 1, total: 2 }] },
    questions: [
      { id: 'q1', skill_name: 'Excel', question: 'Primera pregunta', options: ['Acierto', 'Error'], correct_index: 0, answer_index: 0, is_correct: true, rationale: 'Por esta razón.' },
      { id: 'q2', skill_name: 'Excel', question: 'Segunda pregunta', options: ['Acierto', 'Error'], correct_index: 0, answer_index: 1, is_correct: false },
    ],
  };
  await act(async () => root.render(<VersionResultsPanel detail={detail} onClose={vi.fn()} />));
  expect(container.textContent).toContain('50%');
  expect(container.textContent).toContain('Primera pregunta');
  expect(container.querySelector('.ver-review__breakdown').open).toBe(false);
  expect(container.querySelector('.exam-review-question__explanation').open).toBe(false);
  expect(container.querySelectorAll('.exam-preview__dot')).toHaveLength(0);
  expect(container.querySelector('.exam-review-question__options li.is-correct').textContent).toContain('Elegida · correcta');
  await act(async () => container.querySelector('.exam-review-question__list-toggle').click());
  expect(container.querySelector('.exam-review-question__question-list')).not.toBeNull();
  expect(container.querySelectorAll('.exam-review-question__question-list button')).toHaveLength(2);
  await act(async () => container.querySelector('button[aria-label="Ir a la pregunta 2, fallada"]').click());
  expect(container.textContent).toContain('Segunda pregunta');
  expect(container.textContent).toContain('Respuesta elegida');
  expect(container.querySelector('.exam-review-question__options li.is-chosen').textContent).toContain('Respuesta elegida');
  expect(container.querySelector('.exam-review-question__options li.is-correct').textContent).toContain('Respuesta correcta');
  expect(container.querySelector('.exam-review-question__question-list')).toBeNull();
  await act(async () => container.querySelector('[role="tab"][aria-selected="false"]').click());
  expect(container.textContent).toContain('Segunda pregunta');
  expect(container.textContent).not.toContain('Primera pregunta');
});
