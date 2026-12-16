const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Exporta la lista filtrada de auditoría a CSV (UTF-8 con BOM para Excel). */
export function exportAuditCsv(rows) {
  const headers = [
    'Trabajador',
    'Correo',
    'Cargo',
    'Diagnóstico actual (%)',
    'Diagnóstico anterior (%)',
    'Cambio (pts)',
    'Versiones completadas',
    'Brechas (<70%)',
    'Cursos completados',
    'Cursos en curso',
    'Cursos vencidos',
    'Estado',
  ];

  const statusLabel = (person) => {
    if (person.courses.overdue > 0) return 'Cursos vencidos';
    if (person.pending) return 'Diagnóstico pendiente';
    if (person.overall === null) return 'Sin diagnóstico';
    if (person.gapsCount > 0 || person.overall < 70) return 'Con brechas';
    return 'En meta';
  };

  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map(person => [
      person.name,
      person.email || '',
      person.cargo,
      person.overall ?? '',
      person.previous ?? '',
      person.change ?? '',
      person.versionsCount,
      person.gapsCount,
      person.courses.completed,
      person.courses.active,
      person.courses.overdue,
      statusLabel(person),
    ].map(csvCell).join(',')),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `auditoria-equipo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
