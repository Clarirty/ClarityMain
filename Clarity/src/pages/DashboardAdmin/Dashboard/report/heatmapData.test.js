import { describe, expect, it } from 'vitest';
import { areaGroups, personAreaCell, teamAreaCell } from './heatmapData';

const columns = [
  { id: 'a', name: 'Excel', area: 'Técnicas' },
  { id: 'b', name: 'Jira', area: 'Técnicas' },
  { id: 'c', name: 'Escucha', area: 'Blandas' },
];

describe('heatmapData', () => {
  it('agrupa las habilidades por área en el orden del mapa', () => {
    expect(areaGroups(columns).map(group => [group.area, group.columns.map(column => column.id)])).toEqual([['Técnicas', ['a', 'b']], ['Blandas', ['c']]]);
  });

  it('el resultado de una persona en un área es el promedio de sus habilidades, y el antes compara solo las que tenían resultado anterior', () => {
    const row = { cells: { a: { score: 40, previous: 20 }, b: { score: 80, previous: null } } };
    const [tecnicas, blandas] = areaGroups(columns);
    expect(personAreaCell(row, tecnicas)).toEqual({ score: 60, previous: 40 });
    expect(personAreaCell(row, blandas)).toEqual({ score: null, previous: null });
  });

  it('el equipo usa el mismo dato por área que Resumen', () => {
    const [tecnicas, blandas] = areaGroups(columns);
    const areas = [{ name: 'Técnicas', current: 55, change: -5 }, { name: 'Blandas', current: 30, change: null }];
    expect(teamAreaCell(areas, tecnicas)).toEqual({ score: 55, previous: 60 });
    expect(teamAreaCell(areas, blandas)).toEqual({ score: 30, previous: null });
  });

});
