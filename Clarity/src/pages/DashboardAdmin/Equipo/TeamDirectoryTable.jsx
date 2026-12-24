import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, BookOpen, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { Badge } from '@/components/ui';
import { StreakCell } from './MemberStreak';
import { initials, needsAttention, reasonFor, statusOf } from './teamStatus';
import './TeamDirectoryTable.css';

const PAGE_SIZE = 8;

const byName = (a, b) => a.name.localeCompare(b.name, 'es');
const courseRatio = member => (member.courses.total ? member.courses.completed / member.courses.total : -1);
// Sin resultado (pendiente o sin examen) va al final en los dos sentidos.
const diagnosticScore = member => (member.diagnostic.pending || member.diagnostic.score === null ? null : member.diagnostic.score);
// Cuánto necesita atención: vencidos pesan más que el diagnóstico pendiente, y este más que las competencias por reforzar.
const priority = member => (member.courses.overdue > 0 ? 3000 + member.courses.overdue : 0)
  + (member.diagnostic.pending ? 2000 : 0) + (member.gaps?.length || 0) * 10;

/** Columnas ordenables. `value` devuelve el número o texto que se compara; null siempre queda al final. */
const COLUMNS = [
  { id: 'name', label: 'Persona', value: member => member.name, text: true },
  { id: 'cargo', label: 'Cargo', value: member => member.cargo || null, text: true },
  { id: 'courses', label: 'Cursos', value: courseRatio },
  { id: 'diagnostic', label: 'Diagnóstico', value: diagnosticScore },
  { id: 'streak', label: 'Racha', value: (member, streaks) => streaks?.get(member.id)?.current ?? null },
  { id: 'priority', label: 'Estado', value: priority },
];

const SORT_LABEL = { ascending: 'de menor a mayor', descending: 'de mayor a menor' };

// Primera, última, actual y vecinas.
const pageNumbers = (page, total) => [...new Set([1, page - 1, page, page + 1, total].filter(value => value >= 1 && value <= total))].sort((a, b) => a - b);

/**
 * TeamDirectoryTable — el directorio del equipo: casilla para elegir, filas de una línea (tarjetas en el celular), botón para
 * asignar un curso y páginas. Las columnas se ordenan al tocarlas (la primera vez de mayor a menor; el nombre, de la A a la Z).
 *
 * @param {Array}    members      - Personas ya filtradas.
 * @param {Map|null} streaks      - user_id → racha (null mientras carga o si no se pudo cargar).
 * @param {Function} onOpen       - Abre la ficha de la persona.
 * @param {Function} canSelect    - Si a la persona se le pueden asignar cursos.
 * @param {Set}      selected     - ids marcados.
 * @param {Function} onToggle     - Marca o desmarca un id.
 * @param {Function} onAssign     - Asignar un curso a una persona.
 * @param {number}   page         - Página actual (base 1).
 * @param {Function} onPageChange
 */
export default function TeamDirectoryTable({ members, streaks, onOpen, canSelect, selected, onToggle, onAssign, page, onPageChange }) {
  const [sort, setSort] = useState(null);

  const rows = useMemo(() => {
    if (!sort) return members;
    const column = COLUMNS.find(item => item.id === sort.key);
    const sign = sort.direction === 'ascending' ? 1 : -1;
    return [...members].sort((a, b) => {
      const left = column.value(a, streaks);
      const right = column.value(b, streaks);
      if (left === null && right === null) return byName(a, b);
      if (left === null) return 1;
      if (right === null) return -1;
      const diff = column.text ? String(left).localeCompare(String(right), 'es') : left - right;
      return diff * sign || byName(a, b);
    });
  }, [members, streaks, sort]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);

  const toggle = column => {
    setSort(active => {
      const first = column.text ? 'ascending' : 'descending';
      if (active?.key !== column.id) return { key: column.id, direction: first };
      return { key: column.id, direction: active.direction === 'ascending' ? 'descending' : 'ascending' };
    });
    onPageChange(1);
  };

  const onRowKey = (event, member) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(member); }
  };
  const stop = event => event.stopPropagation();

  return (
    <>
      <div className="team-table" role="region" aria-label="Directorio del equipo" tabIndex={0}>
        <table className="data-table data-table--clickable team-table__table">
          <thead>
            <tr>
              <th scope="col" className="team-table__col--select"><span className="team-table__label">Sel.</span></th>
              {COLUMNS.map(column => {
                const active = sort?.key === column.id;
                const Icon = !active ? ArrowUpDown : sort.direction === 'ascending' ? ArrowUp : ArrowDown;
                return (
                  <th key={column.id} scope="col" aria-sort={active ? sort.direction : 'none'} className={`team-table__col--${column.id}`}>
                    <button type="button" className={`team-table__sort${active ? ' is-active' : ''}`} onClick={() => toggle(column)}
                      title={active ? `Ordenado ${SORT_LABEL[sort.direction]}` : 'Ordenar'}>
                      {column.label}
                      <Icon size={13} aria-hidden="true" />
                    </button>
                  </th>
                );
              })}
              <th scope="col" className="team-table__col--assign"><span className="team-table__label">Curso</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map(member => {
              const status = statusOf(member);
              const StatusIcon = status.icon;
              const eligible = canSelect(member);
              return (
                <tr key={member.id} tabIndex={0} className={`team-member${needsAttention(member) ? ' team-member--attention' : ''}${selected.has(member.id) ? ' is-selected' : ''}`}
                  onClick={() => onOpen(member)} onKeyDown={event => onRowKey(event, member)} aria-label={`Abrir el perfil de ${member.name}`} title={reasonFor(member)}>
                  <td className="team-table__col--select" onClick={stop}>
                    <input type="checkbox" aria-label={`Seleccionar a ${member.name}`} checked={selected.has(member.id)} disabled={!eligible} onChange={() => onToggle(member.id)} />
                  </td>
                  <td className="team-table__col--name">
                    <span className="team-member__identity" title={member.email}>
                      <span className="team-member__avatar">{initials(member.name)}</span>
                      <strong>{member.name}</strong>
                    </span>
                  </td>
                  <td data-label="Cargo" className="team-member__cargo">{member.cargo || '—'}</td>
                  <td data-label="Cursos">
                    <span className="team-member__courses">
                      {member.courses.completed} de {member.courses.total}
                      {member.courses.overdue > 0 && <Badge variant="danger" dot={false}><Clock3 size={12} aria-hidden="true" /> Vencido</Badge>}
                    </span>
                  </td>
                  <td data-label="Diagnóstico" className="team-member__score">{member.diagnostic.pending ? 'Pendiente' : member.diagnostic.score === null ? '—' : `${member.diagnostic.score}%`}</td>
                  <td data-label="Racha"><StreakCell streak={streaks?.get(member.id) || null} /></td>
                  <td data-label="Estado"><Badge variant={status.variant} dot={false}><StatusIcon size={12} aria-hidden="true" /> {status.label}</Badge></td>
                  <td className="team-table__col--assign" onClick={stop}>
                    <button type="button" className="team-table__assign" aria-label={`Asignar un curso a ${member.name}`} title="Asignar curso" disabled={!eligible} onClick={() => onAssign(member.id)}>
                      <BookOpen size={16} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="team-table__footer">
        <span>{start + 1}–{start + visible.length} de {rows.length}</span>
        {totalPages > 1 && (
          <nav className="team-table__pages" aria-label="Páginas del directorio">
            <button type="button" onClick={() => onPageChange(current - 1)} disabled={current <= 1} aria-label="Página anterior"><ChevronLeft size={14} /></button>
            {pageNumbers(current, totalPages).map(value => <button key={value} type="button" aria-current={value === current ? 'page' : undefined} onClick={() => onPageChange(value)}>{value}</button>)}
            <button type="button" onClick={() => onPageChange(current + 1)} disabled={current >= totalPages} aria-label="Página siguiente"><ChevronRight size={14} /></button>
          </nav>
        )}
      </div>
    </>
  );
}
