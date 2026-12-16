import { describe, expect, it } from 'vitest';
import { areaComparison, prioritiesFor, trendPoints } from './decisionData';

const report = {
  areas: [
    { name: 'Comunicación', current: 42, peopleBelow: 3 },
    { name: 'Herramientas', current: 68, peopleBelow: 2 },
    { name: 'Liderazgo', current: 82, peopleBelow: 0 },
  ],
  competencies: [
    { id: 's1', name: 'Escucha', area: 'Comunicación', subcategory: 'Escucha activa', current: 40 },
    { id: 's2', name: 'Escritura', area: 'Comunicación', subcategory: 'Expresión escrita', current: 60 },
    { id: 's3', name: 'Excel', area: 'Herramientas', subcategory: 'Datos', current: 80 },
  ],
};

describe('datos del resumen para decisiones', () => {
  it('compara solo áreas evaluadas por la persona y promedia sus competencias', () => {
    const person = { skillDetails: [
      { id: 's1', name: 'Escucha', area: 'Comunicación', subcategory: 'Escucha activa', score: 40 },
      { id: 's2', name: 'Escritura', area: 'Comunicación', subcategory: 'Expresión escrita', score: 60 },
      { id: 's3', name: 'Excel', area: 'Herramientas', subcategory: 'Datos', score: 80 },
    ] };
    expect(areaComparison(report, person)).toEqual([
      { area: 'Comunicación', team: 42, score: 50 },
      { area: 'Herramientas', team: 68, score: 80 },
    ]);
    const priorities = prioritiesFor(report, person);
    expect(priorities.map(item => item.name)).toEqual(['Comunicación', 'Herramientas']);
    // Todas las subcategorías del área, de la más baja a la más alta, cada una con su habilidad más baja.
    expect(priorities[0].subcategories.map(item => item.name)).toEqual(['Escucha activa', 'Expresión escrita']);
    expect(priorities[0].subcategories[0].skills[0]).toEqual({ id: 's1', name: 'Escucha', score: 40 });
  });

  it('añade al final, sin habilidades, las subcategorías del área que no tienen nada calificado', () => {
    const withAll = { ...report, areas: report.areas.map(area => area.name === 'Comunicación'
      ? { ...area, subcategories: ['Escucha activa', 'Expresión escrita', 'Negociación', 'Oratoria'] }
      : area) };
    const [comunicacion, herramientas] = prioritiesFor(withAll, null);
    expect(comunicacion.subcategories.map(item => item.name)).toEqual(['Escucha activa', 'Expresión escrita', 'Negociación', 'Oratoria']);
    expect(comunicacion.subcategories[2]).toEqual({ name: 'Negociación', skills: [] });
    // Sin la lista del reporte no se inventa nada: solo las evaluadas.
    expect(herramientas.subcategories.map(item => item.name)).toEqual(['Datos']);
    // Para una persona, lo que ella no tiene calificado también es "sin evaluar".
    const person = { skillDetails: [{ id: 's2', name: 'Escritura', area: 'Comunicación', subcategory: 'Expresión escrita', score: 60 }] };
    expect(prioritiesFor(withAll, person)[0].subcategories.map(item => [item.name, item.skills.length]))
      .toEqual([['Expresión escrita', 1], ['Escucha activa', 0], ['Negociación', 0], ['Oratoria', 0]]);
  });

  it('muestra todas las áreas evaluadas, no solo 4, de la más baja a la más alta', () => {
    const six = { areas: ['F', 'B', 'E', 'A', 'D', 'C'].map((name, index) => ({ name, current: 10 + index * 10, peopleBelow: 1 })), competencies: [] };
    expect(prioritiesFor(six, null).map(item => item.name)).toEqual(['F', 'B', 'E', 'A', 'D', 'C']);
  });

  it('prioriza las áreas más bajas', () => {
    expect(prioritiesFor(report, null).map(item => item.name)).toEqual(['Comunicación', 'Herramientas', 'Liderazgo']);
  });
});

describe('trendPoints', () => {
  const withTrend = { trend: [{ round: 1, average: 37, people: 2 }, { round: 2, average: 22, people: 1 }] };

  it('sin persona usa el promedio del equipo en cada ronda', () => {
    expect(trendPoints(withTrend, null)).toEqual([
      { label: 'Examen 1', primary: 37, hint: '2 personas' },
      { label: 'Examen 2', primary: 22, hint: '1 persona' },
    ]);
  });

  it('con persona usa sus exámenes y compara con el equipo en la misma ronda', () => {
    const person = { exams: [{ version: 4, date: null, overall: 40 }, { version: 7, date: null, overall: 55 }, { version: 9, date: null, overall: 60 }] };
    expect(trendPoints(withTrend, person).map(point => [point.label, point.primary, point.compare])).toEqual([
      ['Examen 1', 40, 37], ['Examen 2', 55, 22], ['Examen 3', 60, null],
    ]);
  });

  it('sin diagnósticos no devuelve puntos', () => {
    expect(trendPoints({ trend: [] }, null)).toEqual([]);
    expect(trendPoints(withTrend, { exams: [] })).toEqual([]);
  });
});
