import { describe, expect, it } from 'vitest';
import { getSkillsForJobTitle } from '../../services/laboratoryService.js';
import { queriesOn } from '../helpers/fakes.js';

const searchedTitle = () => queriesOn('job_title_skills', 'select')[0].ops.find(([name]) => name === 'ilike')[1][1];

// `%` y `_` son comodines de ilike: un cargo escrito con ellos no debe coincidir con cargos ajenos.
describe('la búsqueda de habilidades por cargo compara el texto tal cual', () => {
  it.each([
    ['%', String.raw`\%`],
    ['a_b', String.raw`a\_b`],
    ['100%_real', String.raw`100\%\_real`],
    [String.raw`con\barra`, String.raw`con\\barra`],
    ['  Analista de Datos ', 'analista de datos'],
  ])('el cargo %j se busca como %j', async (title, expected) => {
    await getSkillsForJobTitle(title).catch(() => {});
    expect(searchedTitle()).toBe(expected);
  });
});
