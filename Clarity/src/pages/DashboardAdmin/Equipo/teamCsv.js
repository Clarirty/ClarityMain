import { statusOf } from './teamStatus';

// Las celdas que empiezan con = + - @ se abren como fórmulas en una hoja de cálculo.
const csvCell = value => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

/** Descarga el directorio que se está viendo (con la búsqueda y el filtro aplicados). */
export function downloadTeamCsv(members) {
  const headers = ['Persona', 'Correo', 'Cargo', 'Cursos completados', 'Cursos asignados', 'Cursos vencidos', 'Diagnóstico (%)', 'Estado'];
  const lines = [
    headers.map(csvCell).join(','),
    ...members.map(member => [
      member.name, member.email, member.cargo, member.courses.completed, member.courses.total, member.courses.overdue,
      member.diagnostic.pending ? '' : member.diagnostic.score, statusOf(member).label,
    ].map(csvCell).join(',')),
  ];
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `equipo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
