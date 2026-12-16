import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../services/courseService', () => ({ getCourseAccess: vi.fn(), saveCourseAccess: vi.fn() }));
vi.mock('../CourseRecipientPicker/CourseRecipientPicker', () => ({
  default: ({ onChange }) => <button type="button" onClick={() => onChange({ userIds: ['u1'], groupIds: ['g1'] })}>Elegir grupo y persona</button>,
}));
import { ToastProvider } from '@/components/feedback';
import CourseAccessPanel from './CourseAccessPanel';
import { getCourseAccess, saveCourseAccess } from '../../services/courseService';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, container;
afterEach(async () => { await act(async () => root?.unmount()); container?.remove(); vi.clearAllMocks(); });

const button = text => [...container.querySelectorAll('button')].find(item => item.textContent.trim() === text);
const radio = text => [...container.querySelectorAll('label')].find(item => item.textContent.startsWith(text)).querySelector('input');

async function render(access) {
  getCourseAccess.mockResolvedValueOnce(access);
  const onSaved = vi.fn();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  await act(async () => root.render(<ToastProvider><CourseAccessPanel course={{ id: 'c1', title: 'Ciberseguridad', provider_id: 'p1', provider_name: 'Corporación X' }} onSaved={onSaved} onCancel={() => {}} /></ToastProvider>));
  await act(async () => { await Promise.resolve(); });
  return onSaved;
}

it('no listado pide al menos un grupo o persona y guarda solo esos destinatarios', async () => {
  const onSaved = await render({ course_id: 'c1', mode: 'suggested', due_days: null, recipient_user_ids: [], recipient_group_ids: [] });
  expect(container.textContent).toContain('lo publica Corporación X');
  expect(container.textContent).toContain('Sin plazo');
  expect(radio('Sugerencia').checked).toBe(true);
  await act(async () => radio('No listado').click());
  expect(button('Guardar acceso').disabled).toBe(true);
  await act(async () => button('Elegir grupo y persona').click());
  expect(button('Guardar acceso').disabled).toBe(false);
  saveCourseAccess.mockResolvedValueOnce({ mode: 'unlisted', assigned_now: 1 });
  await act(async () => button('Guardar acceso').click());
  expect(saveCourseAccess).toHaveBeenCalledWith('c1', { mode: 'unlisted', recipient_user_ids: ['u1'], recipient_group_ids: ['g1'] });
  expect(onSaved).toHaveBeenCalled();
});

it('si no se puede guardar, lo explica y no cierra', async () => {
  const onSaved = await render({ course_id: 'c1', mode: 'mandatory', due_days: 7, recipient_user_ids: [], recipient_group_ids: [] });
  expect(container.textContent).toContain('Plazo: 7 días');
  expect(container.textContent).toContain('no le quita el curso a quien ya lo recibió');
  saveCourseAccess.mockRejectedValueOnce(new Error('Una persona o un grupo elegido ya no está disponible.'));
  await act(async () => button('Guardar acceso').click());
  expect(container.textContent).toContain('ya no está disponible');
  expect(onSaved).not.toHaveBeenCalled();
});
