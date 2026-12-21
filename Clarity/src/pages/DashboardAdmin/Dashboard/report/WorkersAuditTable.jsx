import React, { useMemo, useState } from 'react';
import { Badge, Button } from '@/components/ui';
import { Select } from '@/components/form';
import { ChevronLeft, ChevronRight, Download, Eye, Search } from 'lucide-react';
import ReportCard, { CardEmpty } from './ReportCard';
import { toneOf } from './bands';
import Delta from './Delta';
import { exportAuditCsv } from './auditCsv';

const PAGE_SIZE = 12;

const AUDIT_FILTERS = [
  { key: 'all', label: 'Todos', match: () => true },
  { key: 'attention', label: 'Requieren atención', match: p => p.needsAttention },
  { key: 'overdue', label: 'Cursos vencidos', match: p => p.courses.overdue > 0 },
  { key: 'pending', label: 'Diagnóstico pendiente', match: p => p.pending },
  { key: 'improved', label: 'Mejoraron', match: p => p.change !== null && p.change > 0 },
  { key: 'unassessed', label: 'Sin diagnóstico', match: p => p.overall === null },
];

function statusBadge(person) {
  if (person.courses.overdue > 0) return { variant: 'danger', label: 'Cursos vencidos' };
  if (person.pending) return { variant: 'warning', label: 'Pendiente' };
  if (person.overall === null) return { variant: 'neutral', label: 'Sin examen' };
  if (person.gapsCount > 0 || person.overall < 70) return { variant: 'warning', label: 'Con brechas' };
  return { variant: 'success', label: 'En meta' };
}

const SORTERS = {
  priority: (a, b) => Number(b.needsAttention) - Number(a.needsAttention) || (b.courses.overdue - a.courses.overdue) || ((a.overall ?? 101) - (b.overall ?? 101)),
  score_asc: (a, b) => (a.overall ?? 101) - (b.overall ?? 101),
  score_desc: (a, b) => (b.overall ?? -1) - (a.overall ?? -1),
  change_desc: (a, b) => (b.change ?? -999) - (a.change ?? -999),
  name: (a, b) => a.name.localeCompare(b.name, 'es'),
};

/**
 * WorkersAuditTable — tabla de auditoría diseñada para escalar a 100+ usuarios:
 * búsqueda instantánea, filtros por riesgo/estado, ordenamiento, paginación,
 * exportación CSV y apertura de ficha trazable por trabajador.
 */
export default function WorkersAuditTable({ people = [], statusFilter = 'all', onStatusChange, onSelectPerson }) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('priority');
  const [page, setPage] = useState(1);

  const counts = useMemo(
    () => Object.fromEntries(AUDIT_FILTERS.map(filter => [filter.key, people.filter(filter.match).length])),
    [people]
  );

  const filtered = useMemo(() => {
    const activeFilter = AUDIT_FILTERS.find(item => item.key === statusFilter) || AUDIT_FILTERS[0];
    const q = query.trim().toLowerCase();
    return people
      .filter(person => activeFilter.match(person))
      .filter(person => !q || [person.name, person.email, person.cargo].some(field => (field || '').toLowerCase().includes(q)))
      .slice()
      .sort(SORTERS[sortBy] || SORTERS.priority);
  }, [people, statusFilter, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  const handleSearch = value => { setQuery(value); setPage(1); };
  const handleStatus = key => { onStatusChange(key); setPage(1); };

  return (
    <ReportCard
      title="Auditoría individual del equipo"
      subtitle="Resultado, evolución, brechas y cursos de cada persona."
      aside={(
        <Button
          variant="outline"
          size="sm"
          iconLeft={<Download size={14} />}
          onClick={() => exportAuditCsv(filtered)}
          disabled={!filtered.length}
        >
          Exportar CSV ({filtered.length})
        </Button>
      )}
    >
      <div className="mr-audit-toolbar">
        <div className="mr-audit-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={event => handleSearch(event.target.value)}
            placeholder="Buscar trabajador por nombre, correo o cargo…"
            aria-label="Buscar trabajador"
          />
        </div>

        <Select className="mr-audit-sort" label="Ordenar" value={sortBy} onChange={value => { setSortBy(value); setPage(1); }} options={[
          { value: 'priority', label: 'Prioridad de auditoría' }, { value: 'score_asc', label: 'Menor puntaje primero' },
          { value: 'score_desc', label: 'Mayor puntaje primero' }, { value: 'change_desc', label: 'Mayor mejora primero' },
          { value: 'name', label: 'Nombre A–Z' },
        ]} />
      </div>

      <div className="mr-audit-pills" role="tablist" aria-label="Filtrar trabajadores por estado">
        {AUDIT_FILTERS.map(filter => (
          <button
            key={filter.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === filter.key}
            className={`mr-audit-pill${statusFilter === filter.key ? ' is-active' : ''}`}
            onClick={() => handleStatus(filter.key)}
          >
            <span>{filter.label}</span>
            <b>{counts[filter.key] ?? 0}</b>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <CardEmpty>No hay trabajadores que coincidan con este filtro o búsqueda.</CardEmpty>
      ) : (
        <>
          <div className="mr-audit-table-wrap">
            <table className="mr-audit-table">
              <thead>
                <tr>
                  <th scope="col">Trabajador</th>
                  <th scope="col">Diagnóstico</th>
                  <th scope="col">Evolución</th>
                  <th scope="col">Brechas (&lt;70%)</th>
                  <th scope="col">Formación</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="is-right">Trazabilidad</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(person => {
                  const badge = statusBadge(person);
                  return (
                    <tr
                      key={person.id}
                      onClick={() => onSelectPerson(person)}
                      // Enfocable y operable con teclado como las demás filas clicables; el botón «Auditar» de dentro conserva su propio Enter.
                      tabIndex={0}
                      onKeyDown={event => {
                        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                        event.preventDefault();
                        onSelectPerson(person);
                      }}
                      className="mr-audit-row"
                    >
                      <th scope="row">
                        <div className="mr-audit-person">
                          <strong>{person.name}</strong>
                          <small>{person.cargo}{person.email ? ` · ${person.email}` : ''}</small>
                        </div>
                      </th>
                      <td>
                        {person.overall === null ? (
                          <span className="mr-muted">{person.pending ? 'Pendiente' : 'Sin examen'}</span>
                        ) : (
                          <span className={`mr-pill mr-tone--${toneOf(person.overall)}`}>{person.overall}%</span>
                        )}
                      </td>
                      <td>
                        {person.change === null
                          ? <span className="mr-muted">{person.versionsCount === 1 ? '1.º examen' : '—'}</span>
                          : <Delta change={person.change} />}
                      </td>
                      <td>
                        {person.overall === null ? (
                          <span className="mr-muted">—</span>
                        ) : (
                          <span className={person.gapsCount > 0 ? 'is-bad' : 'is-good'}>
                            {person.gapsCount} {person.gapsCount === 1 ? 'brecha' : 'brechas'}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="mr-audit-courses">
                          <span>{person.courses.completed} comp</span>
                          <span>·</span>
                          <span>{person.courses.active} act</span>
                          {person.courses.overdue > 0 && (
                            <span className="is-bad">· {person.courses.overdue} venc</span>
                          )}
                        </div>
                      </td>
                      <td><Badge variant={badge.variant}>{badge.label}</Badge></td>
                      <td className="is-right">
                        <button
                          type="button"
                          className="mr-audit-inspect"
                          onClick={event => { event.stopPropagation(); onSelectPerson(person); }}
                        >
                          <Eye size={14} aria-hidden="true" /> Auditar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mr-audit-pagination">
            <span>
              Mostrando {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} de {filtered.length} trabajadores
            </span>
            {totalPages > 1 && (
              <div className="mr-audit-pages">
                <button
                  type="button"
                  onClick={() => setPage(current => Math.max(1, current - 1))}
                  disabled={safePage <= 1}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={15} /> Anterior
                </button>
                <span>Página {safePage} de {totalPages}</span>
                <button
                  type="button"
                  onClick={() => setPage(current => Math.min(totalPages, current + 1))}
                  disabled={safePage >= totalPages}
                  aria-label="Página siguiente"
                >
                  Siguiente <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </ReportCard>
  );
}
