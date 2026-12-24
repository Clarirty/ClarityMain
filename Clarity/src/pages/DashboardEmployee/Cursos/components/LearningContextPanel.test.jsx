import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const saveLearningContext = vi.fn();
vi.mock('../services/coursesService', () => ({
  saveLearningContext: (...args) => saveLearningContext(...args),
  learningScope: learner => ({ expected_user_id: learner?.user_id, expected_company_id: learner?.company_id }),
}));

import LearningContextPanel from './LearningContextPanel';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const learner = { user_id: 'u1', company_id: 'c1' };
const taxonomy = [{ id: 's1', skill: 'Excel' }, { id: 's2', skill: 'Liderazgo' }];
let root;
let container;
let onSaved;
const $ = selector => container.querySelector(selector);
const launcher = () => $('.plan-card__open');
const bubbles = () => [...container.querySelectorAll('.plan-chat__bubble:not(.plan-chat__typing)')].map(node => node.firstChild.textContent);
const answers = () => [...container.querySelectorAll('.plan-chat__answer')].map(node => node.textContent);
const button = text => [...container.querySelectorAll('button')].find(node => node.textContent.trim() === text);
const reply = async value => {
  const field = $('.plan-composer textarea');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => $('.plan-composer').requestSubmit());
};
const show = (context, typingMs = 0) => act(async () => {
  root.render(<LearningContextPanel context={context} learner={learner} taxonomy={taxonomy} onSaved={onSaved} onReload={() => {}} typingMs={typingMs} />);
});

beforeEach(() => {
  saveLearningContext.mockReset().mockResolvedValue({ version: 1 });
  onSaved = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => { vi.useRealTimers(); await act(async () => root.unmount()); container.remove(); });

describe('Plan de estudio: una tarjeta que abre un chat corto, no un bot', () => {
  it('sin plan, la tarjeta pregunta si tiene uno; el chat explica para qué sirve y pregunta una cosa a la vez', async () => {
    await show(null);
    expect(launcher().textContent).toBe('Armar mi plan');
    expect($('.plan-card').textContent).toContain('Cuéntanos qué quieres lograr');
    await act(async () => launcher().click());
    expect(bubbles()).toEqual([expect.stringContaining('mejoramos el algoritmo que te sugiere cursos'), '¿Qué quieres lograr?']);
    expect($('.learning-context-panel__card').textContent).not.toMatch(/asistente|bot/i);
    expect($('.plan-composer__send').disabled).toBe(true);
    expect(button('Omitir')).toBeUndefined();
  });

  it('cada mensaje "se escribe" antes de aparecer', async () => {
    vi.useFakeTimers();
    await show(null, 500);
    await act(async () => launcher().click());
    expect($('.plan-chat__typing')).not.toBeNull();
    expect(bubbles()).toEqual([]);
    expect($('.plan-composer textarea').disabled).toBe(true);
    await act(async () => vi.advanceTimersByTime(500));
    expect(bubbles()).toHaveLength(1);
    expect($('.plan-chat__typing')).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(500));
    expect(bubbles()[1]).toBe('¿Qué quieres lograr?');
    expect($('.plan-chat__typing')).toBeNull();
    expect($('.plan-composer textarea').disabled).toBe(false);
  });

  it('responde, omite, elige áreas y guarda su plan', async () => {
    await show(null);
    await act(async () => launcher().click());
    await reply('Dominar Excel para mis reportes');
    expect(answers()).toEqual(['Dominar Excel para mis reportes']);
    expect(bubbles().at(-1)).toBe('¿En qué proyecto o tarea lo usarías?');
    await act(async () => button('Omitir').click());
    await reply('Reportes en la mitad del tiempo');
    await act(async () => [...container.querySelectorAll('.plan-chat ~ footer button')].find(node => node.textContent.trim() === 'Excel').click());
    await act(async () => button('Listo').click());
    expect(answers()).toEqual(['Dominar Excel para mis reportes', 'Lo dejé en blanco', 'Reportes en la mitad del tiempo', 'Excel']);
    expect(bubbles().at(-1)).toContain('Puedes cambiar esto cuando quieras');
    await act(async () => button('Guardar mi plan').click());
    expect(saveLearningContext).toHaveBeenCalledWith({
      goal_summary: 'Dominar Excel para mis reportes', project_context: '', desired_outcome: 'Reportes en la mitad del tiempo', interested_skill_ids: ['s1'],
      expected_user_id: 'u1', expected_company_id: 'c1', expected_version: 0,
    });
    expect(onSaved).toHaveBeenCalledWith({ version: 1 });
  });

  it('con un plan guardado, la tarjeta invita a actualizarlo; se toca una respuesta, se cambia y vuelve al final', async () => {
    await show({ version: 3, goal_summary: 'Aprender a liderar mi equipo', project_context: '', desired_outcome: '', interested_skill_ids: ['s2'] });
    expect(launcher().textContent).toBe('Actualizar mi plan');
    expect($('.plan-card').textContent).toContain('Tu contexto: Aprender a liderar mi equipo');
    await act(async () => launcher().click());
    expect(answers()).toEqual(['Aprender a liderar mi equipo', 'Lo dejé en blanco', 'Lo dejé en blanco', 'Liderazgo']);
    expect(button('Guardar cambios').disabled).toBe(true);
    await act(async () => container.querySelectorAll('.plan-chat__answer')[2].click());
    expect(bubbles().at(-1)).toBe('¿Qué resultado esperas conseguir?');
    await reply('Reuniones más cortas');
    expect(answers()).toEqual(['Aprender a liderar mi equipo', 'Lo dejé en blanco', 'Reuniones más cortas', 'Liderazgo']);
    expect(button('Guardar cambios').disabled).toBe(false);
  });

  it('las áreas marcadas en la tarjeta llegan elegidas a la conversación', async () => {
    await show({ version: 1, goal_summary: 'Aprender a liderar mi equipo', project_context: '', desired_outcome: '', interested_skill_ids: ['s2'] });
    await act(async () => [...container.querySelectorAll('.plan-card__chips button')].find(node => node.textContent === 'Excel').click());
    expect($('.plan-card__actions').textContent).toContain('2 áreas elegidas');
    await act(async () => launcher().click());
    expect(answers().at(-1)).toBe('Liderazgo · Excel');
    expect(button('Guardar cambios').disabled).toBe(false);
  });
});
