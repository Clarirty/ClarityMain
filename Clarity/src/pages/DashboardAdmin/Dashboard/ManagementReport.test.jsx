import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest }));

import ManagementReport from './report/ManagementReport';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function makeReport(totalWorkers = 25) {
  const people = Array.from({ length: totalWorkers }, (_, idx) => {
    const num = idx + 1;
    const overdue = num === 1 ? 1 : 0;
    const improved = num === 2;
    return {
      id: `u${num}`,
      name: `Trabajador ${String(num).padStart(2, '0')}`,
      email: `user${num}@empresa.co`,
      cargo: num % 2 === 0 ? 'Analista' : 'Vendedor',
      pending: num === 3,
      overall: num === 3 ? null : improved ? 85 : 65,
      previous: improved ? 55 : null,
      change: improved ? 30 : null,
      lastExamDate: num === 3 ? null : '2026-10-15T00:00:00Z',
      versionsCount: num === 3 ? 0 : improved ? 2 : 1,
      exams: num === 3 ? [] : improved ? [{ version: 1, date: '2026-08-01', overall: 55 }, { version: 2, date: '2026-10-15', overall: 85 }] : [{ version: 1, date: '2026-10-15', overall: 65 }],
      skillDetails: num === 3 ? [] : [{ id: 's1', name: 'Excel', area: 'Herramientas', score: improved ? 85 : 65, previous: improved ? 55 : null }],
      gapsCount: num === 3 || improved ? 0 : 1,
      courses: {
        active: 1,
        completed: improved ? 2 : 0,
        overdue,
        total: improved ? 3 : 1,
        items: [{ id: `c${num}`, title: 'Excel Aplicado', origin: 'Diagnóstico', status: improved ? 'completed' : 'in_progress', dueAt: '2026-11-01', overdue: overdue > 0 }],
      },
      needsAttention: overdue > 0 || num === 3 || !improved,
    };
  });

  return {
    filters: { people: people.map(p => ({ id: p.id, name: p.name })), cargos: ['Analista', 'Vendedor'], areas: ['Herramientas'] },
    threshold: 70,
    summary: { people: totalWorkers, assessed: totalWorkers - 1, pending: 1, coverage: 96, average: { current: 66, change: 30, trend: 'up', repeaters: 1 }, improved: 1, declined: 0, steady: 0, atRisk: { count: totalWorkers - 2, ofRepeaters: 0, previousOfRepeaters: 1 }, gaps: totalWorkers - 2 },
    levels: [{ key: 'excellent', label: 'Excelente', count: 1 }, { key: 'good', label: 'Adecuado', count: 0 }, { key: 'developing', label: 'En desarrollo', count: totalWorkers - 2 }, { key: 'critical', label: 'Crítico', count: 0 }, { key: 'none', label: 'Sin diagnóstico', count: 1 }],
    trend: [{ round: 1, average: 64, people: totalWorkers - 1 }, { round: 2, average: 85, people: 1 }],
    competencies: [{ id: 's1', name: 'Excel', area: 'Herramientas', current: 66, previous: 55, change: 30, trend: 'up', people: totalWorkers - 1, below: totalWorkers - 2 }],
    matrix: {
      columns: [{ id: 's1', name: 'Excel', area: 'Herramientas', average: 66, previous: 55, change: 30, trend: 'up', people: totalWorkers - 1 }],
      rows: people.map(p => ({ id: p.id, name: p.name, cargo: p.cargo, pending: p.pending, overall: p.overall, change: p.change, cells: p.overall === null ? {} : { s1: { score: p.overall, previous: p.previous } } })),
    },
    areas: [{ name: 'Herramientas', current: 66, change: 30, trend: 'up', results: totalWorkers - 1, bands: { ok: 1, mid: totalWorkers - 2, low: 0 }, peopleBelow: totalWorkers - 2 }],
    cargos: [{ name: 'Analista', people: 12, assessed: 12, pending: 0, average: 67, change: 30, trend: 'up', atRisk: 11 }],
    movers: { people: { improved: [{ id: 'u2', name: 'Trabajador 02', cargo: 'Analista', previous: 55, current: 85, change: 30 }], declined: [] }, competencies: { improved: [], declined: [] } },
    courses: { active: totalWorkers, completed: 2, overdue: 1, completionRate: 7 },
    people,
    impact: { withCompletedCourse: { count: 1, average: 85, repeaters: 1, averageChange: 30, improved: 1 }, withoutCompletedCourse: { count: totalWorkers - 2, average: 65 }, gapsClosed: 1, totalEvaluatedSkills: totalWorkers - 1 },
  };
}

let root;
let container;
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });

beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue(makeReport(25));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('Admin Dashboard: auditoría escalable e impacto', () => {
  it('pagina trabajadores, filtra por riesgo/búsqueda y abre la trazabilidad individual', async () => {
    await act(async () => root.render(<ManagementReport report={makeReport(25)} />));
    await flush();

    expect(container.textContent).toContain('Personas que subieron');
    expect(container.textContent).toContain('Metas alcanzadas');
    expect(container.textContent).toContain('Radar de decisiones');
    expect(container.textContent).not.toContain('1–12 de 25');
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find(btn => btn.textContent === 'Personas').click());
    expect(container.textContent).toContain('1–12 de 25');
    expect(container.textContent).not.toContain('Metas alcanzadas');

    const goal = [...container.querySelectorAll('.mr-chips button')].find(el => el.textContent === 'En meta');
    await act(async () => goal.click());
    expect(container.textContent).toContain('Trabajador 02');
    expect(container.textContent).toContain('1–1 de 1');

    await act(async () => container.querySelector('tr.mr-row').click());

    expect(document.body.textContent).toContain('Historial de diagnósticos (2)');
    expect(document.body.textContent).toContain('Excel Aplicado');
    expect(document.body.textContent).toContain('Versión 2');
  });

  it('muestra el desglose por áreas de competencia en la pestaña correspondiente', async () => {
    await act(async () => root.render(<ManagementReport report={makeReport(25)} />));
    await flush();

    const areasTab = [...container.querySelectorAll('[role="tab"]')].find(btn => btn.textContent === 'Áreas y cambios');
    await act(async () => areasTab.click());

    expect(container.textContent).toContain('Por área de competencia');
    expect(container.textContent).toContain('Herramientas');
    expect(container.textContent).not.toContain('Personas que subieron');
    await act(async () => [...container.querySelectorAll('.mr-seg [role="tab"]')].find(btn => btn.textContent === 'Por cargo').click());
    expect(container.textContent).toContain('Por cargo');
    expect(container.textContent).not.toContain('Por área de competencia');
  });

  it('el mapa muestra una columna por área, sin el detalle de cada habilidad, y una persona abre su ficha', async () => {
    const report = makeReport(4);
    report.matrix.columns.push({ id: 's2', name: 'Liderazgo', area: 'Blandas', average: 40, previous: null, change: null, trend: null, people: 3 });
    report.matrix.rows = report.matrix.rows.map(row => (row.overall === null ? row : { ...row, cells: { ...row.cells, s2: { score: 40, previous: null } } }));
    report.areas.push({ name: 'Blandas', current: 40, change: null, trend: null, results: 3, bands: {}, peopleBelow: 3 });
    await act(async () => root.render(<ManagementReport report={report} />));
    await flush();
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find(btn => btn.textContent === 'Mapa de competencias').click());
    expect([...container.querySelectorAll('.mr-heat thead th')].map(th => th.textContent)).toEqual(['Cargo', 'Herramientas', 'Blandas']);
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find(btn => btn.textContent === 'Por persona').click());

    expect([...container.querySelectorAll('.mr-heat thead th')].map(th => th.textContent)).toEqual(['Persona', 'General', 'Herramientas', 'Blandas']);
    expect(container.querySelector('.mr-heat').textContent).not.toContain('Liderazgo');

    const row = [...container.querySelectorAll('.mr-heat tbody tr')].find(tr => tr.textContent.includes('Trabajador 02'));
    await act(async () => row.click());
    expect(document.body.textContent).toContain('Historial de diagnósticos (2)');
  });
});
