import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest: request }));
import CourseRecipientPicker from './CourseRecipientPicker';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, container;
afterEach(async () => { await act(async () => root?.unmount()); container?.remove(); request.mockReset(); });

const type = async (input, text) => act(async () => {
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const options = () => [...document.querySelectorAll('[role="option"]')];

it('un solo buscador sugiere grupos y personas a la vez, y cuenta a quiénes llega sin repetir', async () => {
  request.mockResolvedValue({
    people: [{ id: 'u1', full_name: 'Ana', email: 'ana@x.co', cargo: 'Analista' }, { id: 'u2', full_name: 'Luis', email: 'luis@x.co', cargo: 'Contador' }],
    groups: [{ id: 'g1', name: 'Recursos Humanos', member_ids: ['u1'] }],
  });
  const onChange = vi.fn();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  const draw = props => act(async () => root.render(<MemoryRouter><CourseRecipientPicker userIds={[]} groupIds={[]} onChange={onChange} {...props} /></MemoryRouter>));
  await draw();
  expect(request).toHaveBeenCalledWith('/company-profile/assignments/options', expect.any(Object));
  expect(container.textContent).toContain('Elige al menos un grupo o una persona.');
  const search = container.querySelector('input[type="search"]');
  await type(search, 'r');
  // Primero lo que empieza por lo escrito (el grupo) y luego lo que lo contiene (el cargo de Luis).
  expect(options().map(option => option.textContent)).toEqual([expect.stringContaining('Recursos Humanos'), expect.stringContaining('Luis')]);
  expect(options()[0].textContent).toContain('Grupo · 1 persona');
  await type(search, 'ana');
  expect(options().map(option => option.textContent)).toEqual([expect.stringContaining('Ana')]);
  await act(async () => options()[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
  expect(onChange).toHaveBeenLastCalledWith({ userIds: ['u1'], groupIds: [] });
  await type(search, 'recursos');
  await act(async () => search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(onChange).toHaveBeenLastCalledWith({ userIds: [], groupIds: ['g1'] });
  await draw({ userIds: ['u1', 'u2'], groupIds: ['g1'] });
  expect(container.textContent).toContain('Lo recibirán 2 personas');
  // Lo ya elegido no se vuelve a sugerir y se puede quitar desde su ficha.
  await type(search, 'a');
  expect(options().some(option => option.textContent.includes('Ana'))).toBe(false);
  await act(async () => container.querySelector('button[aria-label="Quitar Luis"]').click());
  expect(onChange).toHaveBeenLastCalledWith({ userIds: ['u1'], groupIds: ['g1'] });
  expect(container.querySelector('a').getAttribute('href')).toBe('/admin/equipo?vista=grupos');
});
