import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../app.js';
import { authAs } from '../helpers/fakes.js';

const UUID = '00000000-0000-4000-8000-000000000001';

// Antes estos casos llegaban a Postgres y volvían como un 500 genérico (22P02 por uuid mal formado, o un CHECK de largo).
describe('validación de ids y largos antes de llegar a la base', () => {
  beforeEach(() => authAs.admin());

  it('una habilidad de más de 160 caracteres se rechaza con 400 (la base admite 160)', async () => {
    const res = await request(app).post('/api/taxonomy').send({ skill: 'a'.repeat(161), category: 'C', subcategory: 'S' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('160');
  });

  it('el borrado masivo de taxonomía exige uuids', async () => {
    expect((await request(app).post('/api/taxonomy/bulk-delete').send({ ids: ['abc'] })).status).toBe(400);
  });

  it.each([
    ['/api/laboratory/generate-exam', { userId: 'abc', jobTitle: 'Contador', skillIds: [UUID] }],
    ['/api/laboratory/generate-exam', { userId: UUID, jobTitle: 'Contador', skillIds: ['x'] }],
    ['/api/laboratory/approve-skills', { jobTitle: 'Contador', skillIds: ['x'] }],
    ['/api/laboratory/regenerate-skill', { userId: UUID, jobTitle: 'Contador', skillId: 'x' }],
  ])('%s con un id que no es uuid responde 400', async (url, body) => {
    expect((await request(app).post(url).send(body)).status).toBe(400);
  });

  it('un ticket con company_id que no es uuid responde 400', async () => {
    const res = await request(app).post('/api/tickets').send({ title: 'Hola', description: 'Algo', company_id: 'abc' });
    expect(res.status).toBe(400);
  });
});
