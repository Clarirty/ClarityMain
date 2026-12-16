import React, { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./CompanyAudiencePicker', () => ({ default: () => <div>Selector de organizaciones</div> }));
vi.mock('./CourseRecipientPicker/CourseRecipientPicker', () => ({ default: ({ onChange }) => <button type="button" onClick={() => onChange({ userIds: ['u1'], groupIds: ['g1'] })}>Selector de personas y grupos</button> }));
import CoursePublicationFields from './CoursePublicationFields';
import { assignmentModeLabel, dueDaysError, hasRecipients, toDueDays } from './coursePublication';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, container, latest;
afterEach(async () => { await act(async () => root?.unmount()); container?.remove(); latest = null; });

function Harness({ initial, context }) {
  const [data, setData] = useState(initial);
  useEffect(() => { latest = data; }, [data]);
  return <CoursePublicationFields data={data} context={context} onChange={(field, value) => setData(previous => ({ ...previous, [field]: value }))} />;
}

async function render(initial, context) {
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  await act(async () => root.render(<Harness initial={{ status: 'draft', visibility: 'public', audience_company_ids: [], due_days: null, mandatory: false, ...initial }} context={context} />));
}

const radio = label => [...container.querySelectorAll('label')].find(item => item.textContent.startsWith(label)).querySelector('input');

it('Developer: organizaciones elegidas y global son siempre sugerencia; el modo lo decide cada empresa', async () => {
  await render({ mandatory: true, unlisted: true }, { role: 'Developer', companies: [] });
  await act(async () => radio('Organizaciones elegidas').click());
  expect(latest).toMatchObject({ status: 'published', visibility: 'public', mandatory: false, unlisted: false });
  expect(container.textContent).toContain('Su admin decide si lo vuelve obligatorio');
  expect(container.querySelector('#course-due-days')).not.toBeNull();
  expect(container.textContent).not.toContain('¿Cómo llega a las personas?');
  await act(async () => radio('Global').click());
  expect(latest).toMatchObject({ status: 'published', visibility: 'global', mandatory: false });
});

it('Admin: publica para su organización y elige obligatorio o sugerencia', async () => {
  await render({}, { role: 'Admin', companies: [{ id: 'c1', name: 'Azul' }] });
  expect(container.textContent).not.toContain('Global');
  await act(async () => radio('Publicado').click());
  expect(latest).toMatchObject({ status: 'published', visibility: 'public', audience_company_ids: ['c1'], mandatory: false });
  // No repite la organización: el admin solo publica para la suya.
  expect(container.textContent).not.toContain('Organizaciones destinatarias');
  expect(radio('Sugerencia').checked).toBe(true);
  await act(async () => radio('Obligatorio para todos').click());
  expect(latest).toMatchObject({ mandatory: true, unlisted: false });
  expect(container.textContent).not.toContain('Selector de personas y grupos');
  await act(async () => radio('No listado').click());
  expect(latest).toMatchObject({ mandatory: false, unlisted: true });
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Selector de personas y grupos').click());
  expect(latest).toMatchObject({ recipient_user_ids: ['u1'], recipient_group_ids: ['g1'] });
});

it('Developer editando el curso de una empresa no cambia cómo lo comparte su admin', async () => {
  await render({ status: 'published', owner_company_id: 'c1', unlisted: true }, { role: 'Developer', companies: [] });
  expect(container.textContent).toContain('Su admin lo comparte como no listado');
  expect(container.textContent).not.toContain('¿Cómo llega a las personas?');
  expect(container.textContent).not.toContain('Global');
});

it('el plazo se escribe en días; vacío es sin plazo y fuera de rango muestra el error', async () => {
  await render({ status: 'published' }, { role: 'Admin', companies: [{ id: 'c1' }] });
  const input = container.querySelector('#course-due-days');
  const type = async value => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await type('30');
  expect(latest.due_days).toBe(30);
  await type('400');
  expect(container.textContent).toContain('entre 1 y 365');
  await type('');
  expect(latest.due_days).toBeNull();
});

it('helpers del plazo y de la etiqueta', () => {
  expect(toDueDays(' ')).toBeNull();
  expect(toDueDays('12')).toBe(12);
  expect(dueDaysError(null)).toBe('');
  expect(dueDaysError(2.5)).not.toBe('');
  expect(assignmentModeLabel({ status: 'published', visibility: 'global', mandatory: true })).toBe('Sugerencia');
  expect(assignmentModeLabel({ status: 'published', visibility: 'public', mandatory: true })).toBe('Obligatorio');
  expect(assignmentModeLabel({ status: 'draft', visibility: 'public', mandatory: true })).toBe('');
  expect(assignmentModeLabel({ status: 'published', visibility: 'public', unlisted: true })).toBe('No listado');
  expect(hasRecipients({ status: 'published', unlisted: true, recipient_user_ids: [], recipient_group_ids: [] })).toBe(false);
  expect(hasRecipients({ status: 'published', unlisted: true, recipient_group_ids: ['g1'] })).toBe(true);
  expect(hasRecipients({ status: 'draft', unlisted: true })).toBe(true);
});
