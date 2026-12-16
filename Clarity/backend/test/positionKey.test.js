import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPositionName, findPosition, normalizePositionKey, samePosition } from '../utils/positionKey.js';

test('limpiar un cargo colapsa espacios y quita los invisibles, sin tocar mayúsculas ni tildes', () => {
  assert.equal(cleanPositionName('  Analista   de datos \n'), 'Analista de datos');
  assert.equal(cleanPositionName('Conta​dor'), 'Contador');
  assert.equal(cleanPositionName(null), '');
  assert.equal(cleanPositionName(undefined), '');
  assert.equal(cleanPositionName(42), '42');
});

test('la clave ignora mayúsculas, tildes y espacios de más', () => {
  assert.equal(normalizePositionKey('  ANÁLISIS   de Datos '), 'analisis de datos');
  assert.equal(normalizePositionKey('Analisis de datos'), 'analisis de datos');
  assert.equal(normalizePositionKey('Diseñador'), 'disenador');
});

test('dos escrituras del mismo cargo coinciden; cargos distintos no', () => {
  assert.ok(samePosition('Contador', ' contador '));
  assert.ok(samePosition('Auxiliar de Bodega', 'auxiliar  de bodega'));
  assert.ok(samePosition('Gestión', 'gestion'));
  assert.ok(!samePosition('Contador', 'Contadora'));
  assert.ok(!samePosition('Jefe de bodega', 'Auxiliar de bodega'));
});

test('un texto vacío nunca coincide, ni siquiera con otro vacío', () => {
  assert.ok(!samePosition('', ''));
  assert.ok(!samePosition('   ', null));
  assert.ok(!samePosition('Contador', ''));
});

test('buscar en el catálogo devuelve el cargo con su nombre canónico', () => {
  const catalog = [{ id: '1', name: 'Auxiliar de Bodega' }, { id: '2', name: 'Contador' }];
  assert.equal(findPosition(catalog, 'auxiliar de  bodega ').id, '1');
  assert.equal(findPosition(catalog, 'CONTADOR').name, 'Contador');
  assert.equal(findPosition(catalog, 'Gerente'), null);
  assert.equal(findPosition(catalog, '  '), null);
  assert.equal(findPosition(undefined, 'Contador'), null);
});
