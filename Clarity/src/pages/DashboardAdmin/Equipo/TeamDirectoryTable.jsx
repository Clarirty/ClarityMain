import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { StreakCell } from './MemberStreak';
import './TeamDirectoryTable.css';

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
  { id: 'courses', label: 'Cursos', value: courseRatio },
  { id: 'diagnostic', label: 'Diagnóstico', value: diagnosticScore },
  { id: 'priority', label: 'Prioridad', value: priority },
  { id: 'streak', label: 'Racha', value: (member, streaks) => streaks?.get(member.id)?.current ?? null },
];

const SORT_LABEL = { ascending: 'de menor a mayor', descending: 'de mayor a menor' };

/**
 * TeamDirectoryTable — el directorio del equipo como tabla: cabecera fija, scroll interno (se ven unas cuatro
 * personas a la vez) y columnas que se ordenan al tocarlas (la primera vez de mayor a menor; la segunda, al revés;
 * el nombre empieza de la A a la Z). Lo que hay que reforzar va antes que la racha.
 *
 * @param {Array}    members   - Personas ya filtradas.
 * @param {Map|null} streaks   - user_id → racha (null mientras carga o si no se pudo cargar).
 * @param {Function} onOpen    - Abre el perfil de la persona.
 * @param {Function} reasonFor - Texto del estado de la persona.
 */
export default function TeamDirectoryTable({ members, streaks, onOpen, reasonFor }) {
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

  const toggle = column => setSort(current => {
    const first = column.text ? 'ascending' : 'descending';
    if (current?.key !== column.id) return { key: column.id, direction: first };
    return { key: column.id, direction: current.direction === 'ascending' ? 'descending' : 'ascending' };
  });

  const onRowKey = (event, member) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(member); }
  };

  return (
    <div className="team-table" role="region" aria-label="Directorio del equipo" tabIndex={0}>
      <table className="data-table data-table--clickable team-table__table">
        <thead>
          <tr>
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
          </tr>
        </thead>
        <tbody>
          {rows.map(member => (
            <tr key={member.id} tabIndex={0} className={`team-member${member.needsAttention ? ' team-member--attention' : ''}`}
              onClick={() => onOpen(member)} onKeyDown={event => onRowKey(event, member)} aria-label={`Abrir el perfil de ${member.name}`}>
              <td>
                <span className="team-member__identity">
                  <span className="team-member__avatar">{member.name.slice(0, 2).toUpperCase()}</span>
                  <span><strong>{member.name}</strong><span>{member.email}</span><small>{member.cargo} · {member.role === 'Admin' ? 'Administración' : 'Trabajador'}</small></span>
                </span>
              </td>
              <td><span className="team-member__metric"><strong>{member.courses.completed}/{member.courses.total} completados</strong><small>{member.courses.active} en curso</small></span></td>
              <td><span className="team-member__metric"><strong>{member.diagnostic.pending ? 'Pendiente' : member.diagnostic.score === null ? 'Sin resultados' : `${member.diagnostic.score}%`}</strong><small>Último resultado</small></span></td>
              <td><span className={`team-member__state${member.needsAttention ? ' is-attention' : ''}`}>{reasonFor(member)}</span></td>
              <td><StreakCell streak={streaks?.get(member.id) || null} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
