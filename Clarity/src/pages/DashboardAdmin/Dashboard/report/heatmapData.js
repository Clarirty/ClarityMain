/**
 * Datos del mapa de competencias. El mapa muestra una columna por
 * área (la categoría grande), con el promedio de las habilidades de cada una.
 */

const mean = values => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);

/** Áreas en el orden en que llegan las columnas (la más débil primero), con sus habilidades. */
export function areaGroups(columns) {
  return columns.reduce((list, column) => {
    const last = list.at(-1);
    if (last && last.area === column.area) last.columns.push(column);
    else list.push({ area: column.area, columns: [column] });
    return list;
  }, []);
}

/**
 * Resultado de una persona en un área: el promedio de sus habilidades de esa
 * área. El "antes" sale solo de las habilidades que también tenían resultado
 * anterior, para que la flecha compare lo mismo con lo mismo.
 */
export function personAreaCell(row, group) {
  const cells = group.columns.map(column => row.cells?.[column.id]).filter(cell => Number.isFinite(cell?.score));
  const score = mean(cells.map(cell => cell.score));
  if (score === null) return { score: null, previous: null };
  const paired = cells.filter(cell => Number.isFinite(cell.previous));
  if (!paired.length) return { score, previous: null };
  const change = mean(paired.map(cell => cell.score)) - mean(paired.map(cell => cell.previous));
  return { score, previous: score - change };
}

/** Resultado del equipo en un área: el mismo dato que usan Resumen y "Áreas y cambios". */
export function teamAreaCell(areas, group) {
  const area = (areas || []).find(item => item.name === group.area);
  if (!area || !Number.isFinite(area.current)) return { score: null, previous: null };
  return { score: area.current, previous: Number.isFinite(area.change) ? area.current - area.change : null };
}

