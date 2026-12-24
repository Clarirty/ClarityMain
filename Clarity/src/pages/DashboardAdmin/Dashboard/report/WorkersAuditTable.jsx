import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Download, Search } from 'lucide-react';
import { Avatar, Badge, Button } from '@/components/ui';
import { Select } from '@/components/form';
import Delta from './Delta';
import StatusBadge from './StatusBadge';
import { exportAuditCsv } from './auditCsv';
import { personStatus } from './metrics';

const PAGE_SIZE = 12;

const AUDIT_FILTERS = [
  { key: 'all', label: 'Todos' },
  { key: 'goal', label: 'En meta' },
  { key: 'improve', label: 'Por mejorar' },
  { key: 'attention', label: 'Atención' },
  { key: 'none', label: 'Sin diagnóstico' },
];

const SORTERS = {
  priority: (a, b) => Number(b.needsAttention) - Number(a.needsAttention) || (b.courses.overdue - a.courses.overdue) || ((a.overall ?? 101) - (b.overall ?? 101)),
  score_asc: (a, b) => (a.overall ?? 101) - (b.overall ?? 101),
  score_desc: (a, b) => (b.overall ?? -1) - (a.overall ?? -1),
  change_desc: (a, b) => (b.change ?? -999) - (a.change ?? -999),
  name: (a, b) => a.name.localeCompare(b.name, 'es'),
};

/** Páginas con número: las vecinas de la actual, la primera y la última. */
function pageNumbers(page, total) {
  const wanted = [1, page - 1, page, page + 1, total].filter(value => value >= 1 && value <= total);
  return [...new Set(wanted)].sort((a, b) => a - b);
}

/**
 * Personas del informe, para equipos grandes: búsqueda, filtro por estado, orden,
 * páginas, exportación a CSV y la ficha de cada persona.
 */
export default function WorkersAuditTable({ people = [], threshold = 70, statusFilter = 'all', onStatusChange, onSelectPerson }) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('priority');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people
      .filter(person => statusFilter === 'all' || personStatus(person, threshold).key === statusFilter)
      .filter(person => !q || [person.name, person.email, person.cargo].some(field => (field || '').toLowerCase().includes(q)))
      .slice()
      .sort(SORTERS[sortBy] || SORTERS.priority);
  }, [people, statusFilter, query, sortBy, threshold]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  return (
    <div className="mr-box">
      <div className="mr-toolbar">
        <div className="mr-chips" role="group" aria-label="Filtrar por estado">
          <span>Estado</span>
          {AUDIT_FILTERS.map(filter => (
            <button key={filter.key} type="button" aria-pressed={statusFilter === filter.key} onClick={() => { onStatusChange(filter.key); setPage(1); }}>{filter.label}</button>
          ))}
        </div>
        <div className="mr-toolbar__end">
          <div className="mr-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Buscar por nombre, correo o cargo" aria-label="Buscar trabajador" />
          </div>
          <Select className="mr-sort" aria-label="Ordenar" value={sortBy} onChange={value => { setSortBy(value); setPage(1); }} options={[
            { value: 'priority', label: 'Urgentes primero' }, { value: 'score_asc', label: 'Menor resultado primero' },
            { value: 'score_desc', label: 'Mayor resultado primero' }, { value: 'change_desc', label: 'Mayor mejora primero' },
            { value: 'name', label: 'Nombre A–Z' },
          ]} />
          <Button variant="secondary" size="sm" iconLeft={<Download size={14} />} onClick={() => exportAuditCsv(filtered)} disabled={!filtered.length}>CSV ({filtered.length})</Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mr-empty">Nadie coincide con este filtro o búsqueda.</p>
      ) : (
        <>
          <table className="mr-table mr-table--stack mr-table--rows">
            <thead>
              <tr><th scope="col">Persona</th><th scope="col">Cargo</th><th scope="col">Resultado</th><th scope="col">Cambio</th><th scope="col">Cursos</th><th scope="col">Estado</th></tr>
            </thead>
            <tbody>
              {visible.map(person => {
                const status = personStatus(person, threshold);
                return (
                  <tr
                    key={person.id}
                    className="mr-row"
                    tabIndex={0}
                    onClick={() => onSelectPerson(person)}
                    onKeyDown={event => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      onSelectPerson(person);
                    }}
                  >
                    <th scope="row"><span className="mr-person"><Avatar name={person.name} size="xs" />{person.name}</span></th>
                    <td data-label="Cargo">{person.cargo}</td>
                    <td data-label="Resultado">{person.overall === null ? <span className="mr-muted">{person.pending ? 'Pendiente' : 'Sin examen'}</span> : `${person.overall}%`}</td>
                    <td data-label="Cambio">{person.change === null ? <span className="mr-muted">{person.versionsCount === 1 ? 'Un solo diagnóstico' : '—'}</span> : <Delta change={person.change} />}</td>
                    <td data-label="Cursos"><span className="mr-courses">{person.courses.completed} de {person.courses.total}{person.courses.overdue > 0 && <Badge variant="danger"><Clock size={12} aria-hidden="true" /> Vencido</Badge>}</span></td>
                    <td data-label="Estado"><StatusBadge status={status.key} label={status.label} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mr-footer">
            <span>{start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} de {filtered.length}</span>
            {totalPages > 1 && (
              <nav className="mr-pages" aria-label="Páginas">
                <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} aria-label="Página anterior"><ChevronLeft size={14} /></button>
                {pageNumbers(safePage, totalPages).map(value => <button key={value} type="button" aria-current={value === safePage ? 'page' : undefined} onClick={() => setPage(value)}>{value}</button>)}
                <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages} aria-label="Página siguiente"><ChevronRight size={14} /></button>
              </nav>
            )}
          </div>
        </>
      )}
    </div>
  );
}
