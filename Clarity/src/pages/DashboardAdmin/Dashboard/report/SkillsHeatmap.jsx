import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import ReportCard, { CardEmpty } from './ReportCard';
import { TONE_LABELS, toneOf } from './bands';
import { areaGroups, personAreaCell, teamAreaCell } from './heatmapData';

const SORTS = [{ key: 'score', label: 'Menor resultado primero' }, { key: 'name', label: 'A–Z' }];
const HEATMAP_PAGE_SIZE = 15;

/** Una celda del mapa: el resultado en color y una flecha si cambió frente al diagnóstico anterior. */
function Cell({ score, previous, label, strong = false }) {
  if (score === null || score === undefined) return <div className="mr-cell mr-cell--empty" aria-label={`${label}: sin resultado`}>–</div>;
  const diff = previous === null || previous === undefined ? null : score - previous;
  const title = `${label}: ${score}%${diff === null ? '' : ` (antes ${previous}%, ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff)} pts)`}`;
  return (
    <div className={`mr-cell mr-tone--${toneOf(score)}${strong ? ' mr-cell--strong' : ''}`} title={title} aria-label={title}>
      <b>{score}</b>
      {diff !== null && diff !== 0 && <i className={diff > 0 ? 'is-up' : 'is-down'} aria-hidden="true">{diff > 0 ? '▲' : '▼'}</i>}
    </div>
  );
}

/**
 * Mapa de competencias: una fila por persona y una columna por área (la
 * categoría grande), para leer el equipo de un vistazo sin saturar la vista con
 * cada habilidad. Tiene buscador y paginación para auditar 100+ trabajadores;
 * al tocar a una persona se abre su ficha completa.
 */
export default function SkillsHeatmap({ matrix, areas, summary, onSelectPersonId }) {
  const [sort, setSort] = useState('score');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const { columns, rows } = matrix;

  const groups = useMemo(() => areaGroups(columns), [columns]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = !q
      ? rows
      : rows.filter(row => [row.name, row.cargo].some(field => (field || '').toLowerCase().includes(q)));
    if (sort === 'score') return filtered;
    const evaluated = filtered.filter(row => row.overall !== null).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return [...evaluated, ...filtered.filter(row => row.overall === null)];
  }, [rows, sort, query]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / HEATMAP_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * HEATMAP_PAGE_SIZE;
  const visibleRows = sorted.slice(start, start + HEATMAP_PAGE_SIZE);

  const teamAverage = summary.average.current;
  const teamPrevious = summary.average.change === null ? null : teamAverage - summary.average.change;

  return (
    <ReportCard
      className="mr-card--wide"
      title="Mapa de competencias"
      subtitle="Promedio de cada persona por área: lo rojo es lo más bajo."
      aside={(
        <div className="mr-heat-controls">
          <div className="mr-audit-search mr-audit-search--compact">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={event => { setQuery(event.target.value); setPage(1); }}
              placeholder="Filtrar persona o cargo…"
              aria-label="Filtrar mapa de competencias"
            />
          </div>
          <div className="mr-tabs" role="group" aria-label="Orden de las personas">
            {SORTS.map(item => (
              <button key={item.key} type="button" aria-pressed={sort === item.key} className={sort === item.key ? 'is-active' : undefined} onClick={() => { setSort(item.key); setPage(1); }}>{item.label}</button>
            ))}
          </div>
        </div>
      )}
    >
      {columns.length ? (
        <>
          <div className="mr-heat-wrap">
            <table className="mr-heat mr-heat--areas">
              <thead>
                <tr>
                  <th className="mr-heat__person">Persona</th>
                  <th className="mr-heat__overall">General</th>
                  {groups.map(group => <th key={group.area} className="mr-heat__area-col" title={`${group.area} · ${group.columns.length} ${group.columns.length === 1 ? 'habilidad' : 'habilidades'}`}><span>{group.area}</span></th>)}
                </tr>
              </thead>
              <tbody>
                <tr className="mr-heat__team">
                  <th scope="row" className="mr-heat__person"><b>Equipo</b><small>promedio de {summary.assessed} {summary.assessed === 1 ? 'persona' : 'personas'}</small></th>
                  <td><Cell score={teamAverage} previous={teamPrevious} label="Equipo · General" strong /></td>
                  {groups.map(group => <td key={group.area}><Cell {...teamAreaCell(areas, group)} label={`Equipo · ${group.area}`} strong /></td>)}
                </tr>
                {visibleRows.map(row => (
                  <tr
                    key={row.id}
                    className={`${row.overall === null ? 'is-pending' : ''}${onSelectPersonId ? ' mr-heat__row--clickable' : ''}`.trim()}
                    onClick={onSelectPersonId ? () => onSelectPersonId(row.id) : undefined}
                  >
                    <th scope="row" className="mr-heat__person">
                      <b title={row.name}>{row.name}</b>
                      <small>{row.overall === null ? (row.pending ? 'Diagnóstico pendiente' : 'Sin diagnóstico') : row.cargo}</small>
                    </th>
                    <td><Cell score={row.overall} previous={row.change === null ? null : row.overall - row.change} label={`${row.name} · General`} /></td>
                    {groups.map(group => <td key={group.area}><Cell {...personAreaCell(row, group)} label={`${row.name} · ${group.area}`} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mr-heat-footer">
            <ul className="mr-heat-legend" aria-label="Cómo leer los colores">
              {['low', 'mid', 'good', 'great'].map(tone => <li key={tone}><i className={`mr-tone--${tone}`} />{TONE_LABELS[tone]}</li>)}
              <li><i className="mr-heat-legend__up">▲</i> Subió</li>
              <li><i className="mr-heat-legend__down">▼</i> Bajó <span>frente a su diagnóstico anterior</span></li>
            </ul>

            {totalPages > 1 && (
              <div className="mr-audit-pages">
                <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage <= 1} aria-label="Página anterior">
                  <ChevronLeft size={15} /> Anterior
                </button>
                <span>{start + 1}–{Math.min(start + HEATMAP_PAGE_SIZE, sorted.length)} de {sorted.length}</span>
                <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} aria-label="Página siguiente">
                  Siguiente <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        </>
      ) : <CardEmpty>Aún no hay diagnósticos completados con estos filtros.</CardEmpty>}
    </ReportCard>
  );
}
