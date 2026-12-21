import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/providerService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveProviderContext: async () => ({ providerId: 'p1', providerStatus: 'active', organizationId: 'org_prov', providerRole: 'owner' }),
  resolveProviderTableAccess: async () => null,
}));

import app from '../../app.js';
import { authAs, state, queriesOn } from '../helpers/fakes.js';

const COURSE = '00000000-0000-4000-8000-0000000000c1';
const text = (html) => ({ id: 1, type: 'rich_text', data: { text: html } });
const quiz = (questions) => ({ id: 2, type: 'quiz', data: { questions } });
const video = (url) => ({ id: 3, type: 'video', data: { url } });

async function submit(blocks) {
  authAs.provider();
  state.providerMemberships = [{ id: 'om_p' }];
  state.tables.course_catalog = { data: { id: COURSE, provider_id: 'p1', created_by: 'u_prov', review_status: 'draft', due_days: 30, content_blocks: blocks }, error: null };
  state.tables.courses = { data: { id: COURSE, title: 'Curso' }, error: null };
  return request(app).post(`/api/provider/courses/${COURSE}/submit`);
}

// PRV-06: un borrador puede tener bloques a medias, pero lo que llega a revisión no.
describe('enviar a revisión un curso de proveedor con bloques a medias', () => {
  it.each([
    ['una lectura vacía', [text('')]],
    ['una lectura que solo tiene etiquetas vacías', [text('<p><br></p>')]],
    ['un quiz sin preguntas', [quiz([])]],
    ['un quiz con una pregunta en blanco', [quiz([{ question: '  ', options: ['a', 'b'], correctIndex: 0 }])]],
    ['un quiz con una opción en blanco', [quiz([{ question: '¿?', options: ['a', ' '], correctIndex: 0 }])]],
    ['un video sin enlace', [video('')]],
  ])('%s se rechaza con 400 y no pasa a revisión', async (_name, blocks) => {
    const res = await submit(blocks);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Completa las lecturas, videos y preguntas/);
    expect(queriesOn('courses', 'update')).toHaveLength(0);
  });

  it('un curso completo sí se envía', async () => {
    const res = await submit([text('<p>Hola</p>'), quiz([{ question: '¿?', options: ['a', 'b'], correctIndex: 1 }]), video('https://x.test/v')]);
    expect(res.status).toBeLessThan(400);
    expect(queriesOn('courses', 'update')).toHaveLength(1);
  });

  it('una lectura con solo una imagen cuenta como contenido', async () => {
    const res = await submit([text('<p><img src="https://x.test/a.png"></p>')]);
    expect(res.status).toBeLessThan(400);
  });
});
