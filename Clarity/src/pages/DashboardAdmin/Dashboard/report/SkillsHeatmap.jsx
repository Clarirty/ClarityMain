import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Tabs } from '@/components/ui';
import { Select } from '@/components/form';
import { TONE_LABELS, toneOf } from './bands';
import { areaGroups, personAreaCell } from './heatmapData';

const VIEWS = [{ id: 'cargo', label: 'Por cargo' }, { id: 'person', label: 'Por persona' }];
const SORTS = [{ value: 'score', label: 'Menor resultado primero' }, { value: 'name', label: 'Nombre A–Z' }];
const HEATMAP_PAGE_SIZE = 15;

/** Una celda del mapa: el resultado en color; con borde y ▾ si está bajo la meta. */
function Cell({ score, previous, label, threshold }) {
  if (score === null || score === undefined) return <div className="mr-cell mr-cell--empty" aria-label={`${label}: sin resultado`}>—</div>;
  const diff = previous === null || previous === undefined ? null : score - previous;
  const title = `${label}: ${score}%${diff === null ? '' : ` (antes ${previous}%, ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff)} pts)`}`;
  const below = score < threshold;
  return <div className={`mr-cell mr-tone--${toneOf(score)}${below ? ' is-below' : ''}`} title={title} aria-label={title}>{score}%{below && <span aria-hidden="true"> ▾</span>}</div>;
}

const average = values => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);

/**
 * Mapa de competencias: una columna por área (la categoría grande), por cargo o
 * por persona. Por persona tiene buscador y páginas para 100+ trabajadores y al
 * tocar a alguien se abre su ficha.
 */
export default function SkillsHeatmap({ matrix, threshold = 70, onSelectPersonId }) {
  const [view, setView] = useState('cargo');
  const [cargo, setCargo] = useState('');
  const [sort, setSort] = useState('score');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const { columns, rows } = matrix;

  const groups = useMemo(() => areaGroups(columns), [columns]);
  const cargos = useMemo(() => [...new Set(rows.map(row => row.cargo))].sort((a, b) => a.localeCompare(b, 'es')), [rows]);
  const cargoRows = useMemo(() => cargos.map(name => ({
    name,
    cells: groups.map(group => average(rows.filter(row => row.cargo === name).map(row => personAreaCell(row, group).score).filter(Number.isFinite))),
  })), [cargos, groups, rows]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter(row => (!cargo || row.cargo === cargo) && (!q || [row.name, row.cargo].some(field => (field || '').toLowerCase().includes(q))));
    if (sort === 'score') return filtered;
    const evaluated = filtered.filter(row => row.overall !== null).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return [...evaluated, ...filtered.filter(row => row.overall === null)];
  }, [rows, sort, query, cargo]);

  if (!columns.length) return <p className="mr-box mr-empty">Aún no hay diagnósticos completados con estos filtros.</p>;

  const totalPages = Math.max(1, Math.ceil(sorted.length / HEATMAP_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * HEATMAP_PAGE_SIZE;
  const visibleRows = sorted.slice(start, start + HEATMAP_PAGE_SIZE);

  return <div className="mr-map">
    <div className="mr-map__controls">
      <div className="mr-seg"><Tabs tabs={VIEWS} activeTab={view} onChange={setView} size="sm" ariaLabel="Filas del mapa" /></div>
      {view === 'person' && <>
        <Select className="mr-sort" aria-label="Cargo" value={cargo} onChange={value => { setCargo(value); setPage(1); }} options={[{ value: '', label: 'Todos los cargos' }, ...cargos.map(name => ({ value: name, label: name }))]} />
        <div className="mr-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Filtrar persona o cargo" aria-label="Filtrar mapa de competencias" />
        </div>
        <Select className="mr-sort" aria-label="Orden de las personas" value={sort} onChange={value => { setSort(value); setPage(1); }} options={SORTS} />
      </>}
    </div>

    <ul className="mr-legend" aria-label="Cómo leer los colores">
      {['low', 'mid', 'good', 'great'].map(tone => <li key={tone}><i className={`mr-tone--${tone}`} />{TONE_LABELS[tone]}</li>)}
      <li><i className="is-below" />▾ Bajo la meta</li>
      <li>— Sin diagnóstico</li>
    </ul>

    <div className="mr-box">
      <div className="mr-heat-wrap">
        <table className="mr-heat">
          <thead>
            <tr>
              <th className="mr-heat__person">{view === 'cargo' ? 'Cargo' : 'Persona'}</th>
              {view === 'person' && <th>General</th>}
              {groups.map(group => <th key={group.area} title={`${group.area} · ${group.columns.length} ${group.columns.length === 1 ? 'habilidad' : 'habilidades'}`}>{group.area}</th>)}
            </tr>
          </thead>
          <tbody>
            {view === 'cargo'
              ? cargoRows.map(row => <tr key={row.name}>
                <th scope="row" className="mr-heat__person">{row.name}</th>
                {row.cells.map((score, index) => <td key={groups[index].area}><Cell score={score} label={`${row.name} · ${groups[index].area}`} threshold={threshold} /></td>)}
              </tr>)
              : visibleRows.map(row => <tr
                key={row.id}
                className={onSelectPersonId ? 'mr-row' : undefined}
                tabIndex={onSelectPersonId ? 0 : undefined}
                onClick={onSelectPersonId ? () => onSelectPersonId(row.id) : undefined}
                onKeyDown={onSelectPersonId ? event => { if (event.key === 'Enter') onSelectPersonId(row.id); } : undefined}
              >
                <th scope="row" className="mr-heat__person" title={`${row.name} · ${row.cargo}`}>{row.name}</th>
                <td><Cell score={row.overall} previous={row.change === null ? null : row.overall - row.change} label={`${row.name} · General`} threshold={threshold} /></td>
                {groups.map(group => <td key={group.area}><Cell {...personAreaCell(row, group)} label={`${row.name} · ${group.area}`} threshold={threshold} /></td>)}
              </tr>)}
          </tbody>
        </table>
      </div>
      {view === 'person' && <div className="mr-footer">
        <span>{sorted.length ? `${start + 1}–${Math.min(start + HEATMAP_PAGE_SIZE, sorted.length)} de ${sorted.length} personas` : 'Nadie coincide con la búsqueda'}</span>
        {totalPages > 1 && <nav className="mr-pages" aria-label="Páginas del mapa">
          <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} aria-label="Página anterior"><ChevronLeft size={14} /></button>
          <span>{safePage} de {totalPages}</span>
          <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages} aria-label="Página siguiente"><ChevronRight size={14} /></button>
        </nav>}
      </div>}
    </div>
  </div>;
}
