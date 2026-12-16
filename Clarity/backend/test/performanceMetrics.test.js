import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPerformance, compare, performanceStatus } from '../services/performanceMetrics.js';

const exam = (id, version, correct, total = 10) => ({ id, version, completed_at: `2026-0${version}-10T00:00:00Z`, correct_count: correct, total_count: total });
const scores = entries => new Map(Object.entries(entries).map(([examId, skills]) => [examId, new Map(Object.entries(skills).map(([skill, [correct, total]]) => [skill, { correct, total }]))]));
const names = new Map([['excel', 'Excel'], ['lider', 'Liderazgo'], ['comu', 'Comunicación']]);

test('sin exámenes completados no hay datos que comparar', () => {
  assert.deepEqual(buildPerformance({ exams: [] }), { hasData: false, history: [], competencies: [], kpis: null });
});

test('con un solo examen hay puntuación pero ninguna comparación', () => {
  const result = buildPerformance({ exams: [exam('e1', 1, 6)], skillScores: scores({ e1: { excel: [3, 5], lider: [3, 5] } }), names });
  assert.equal(result.kpis.current, 60);
  assert.equal(result.kpis.previous, null);
  assert.equal(result.kpis.trendSincePrevious, null);
  assert.equal(result.kpis.changeSinceStart, null);
  assert.deepEqual(result.competencies.map(item => [item.name, item.current, item.previous, item.trend]), [['Excel', 60, null, null], ['Liderazgo', 60, null, null]]);
});

test('compara el examen más reciente con el anterior y con el primero', () => {
  const result = buildPerformance({
    exams: [exam('e1', 1, 4), exam('e2', 2, 7), exam('e3', 3, 6)],
    skillScores: scores({ e1: { excel: [2, 5], lider: [2, 5] }, e2: { excel: [4, 5], lider: [3, 5] }, e3: { excel: [5, 5], lider: [1, 5] } }),
    names,
  });
  assert.deepEqual(result.history.map(point => point.overall), [40, 70, 60]);
  assert.equal(result.kpis.changeSincePrevious, -10);
  assert.equal(result.kpis.trendSincePrevious, 'down');
  assert.equal(result.kpis.changeSinceStart, 20);
  assert.equal(result.kpis.trendSinceStart, 'up');
  const excel = result.competencies.find(item => item.name === 'Excel');
  const leadership = result.competencies.find(item => item.name === 'Liderazgo');
  assert.deepEqual([excel.current, excel.previous, excel.first, excel.change, excel.trend], [100, 80, 40, 20, 'up']);
  assert.deepEqual([leadership.current, leadership.previous, leadership.first, leadership.change, leadership.trend], [20, 60, 40, -40, 'down']);
});

test('una competencia nueva compara con la última vez que se evaluó, no con un examen donde no estaba', () => {
  const result = buildPerformance({
    exams: [exam('e1', 1, 5), exam('e2', 2, 5), exam('e3', 3, 5)],
    skillScores: scores({ e1: { excel: [1, 5] }, e2: { lider: [5, 5] }, e3: { excel: [4, 5], comu: [3, 5] } }),
    names,
  });
  const excel = result.competencies.find(item => item.name === 'Excel');
  const communication = result.competencies.find(item => item.name === 'Comunicación');
  assert.deepEqual([excel.previous, excel.change], [20, 60]);
  assert.deepEqual([communication.previous, communication.change, communication.trend], [null, null, null]);
});

test('señala la mejor competencia y el área de mejora, y estado según la puntuación', () => {
  const result = buildPerformance({ exams: [exam('e1', 1, 9)], skillScores: scores({ e1: { excel: [5, 5], lider: [2, 5], comu: [4, 5] } }), names });
  assert.deepEqual(result.kpis.best, { name: 'Excel', score: 100 });
  assert.deepEqual(result.kpis.worst, { name: 'Liderazgo', score: 40 });
  assert.equal(result.kpis.status, 'excellent');
  assert.deepEqual([80, 79, 65, 64, 50, 49].map(performanceStatus), ['excellent', 'good', 'good', 'developing', 'developing', 'needs-attention']);
});

test('compare devuelve el sentido del cambio o nada si falta referencia', () => {
  assert.deepEqual(compare(70, 60), { change: 10, trend: 'up' });
  assert.deepEqual(compare(50, 60), { change: -10, trend: 'down' });
  assert.deepEqual(compare(60, 60), { change: 0, trend: 'same' });
  assert.deepEqual(compare(60, null), { change: null, trend: null });
});
