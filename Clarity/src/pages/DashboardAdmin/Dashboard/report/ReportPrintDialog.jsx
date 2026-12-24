import React from 'react';
import ReactDOM from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui';
import { useDialog } from '@/hooks/useDialog';
import { formatDate } from '@/lib/formatDate';
import { decisionRows, latestExamDate, statusBuckets, teamAverage } from './metrics';
import { areaGroups, personAreaCell } from './heatmapData';
import { toneOf } from './bands';
import './print.css';

function Page({ company, cut, number, total, author, children }) {
  return <article className="report-page">
    <header><strong>{company} · Informe de gestión de aprendizaje</strong>{cut && <span>Corte {cut}</span>}</header>
    {children}
    <footer><span>Clarity Learning · Confidencial</span><span>Generado el {formatDate(new Date())}{author ? ` por ${author}` : ''} · Página {number} de {total}</span></footer>
  </article>;
}

/** Vista previa del informe en hojas; «Imprimir o guardar PDF» usa el diálogo de impresión del navegador. */
export default function ReportPrintDialog({ report, company = 'Tu empresa', author, onClose }) {
  const ref = useDialog(true, onClose);
  const buckets = statusBuckets(report);
  const average = teamAverage(report);
  const threshold = report.threshold || 70;
  const last = latestExamDate(report);
  const cut = last ? formatDate(last) : null;
  const gap = average === null ? null : threshold - average;
  const rows = decisionRows(report).slice(0, 5);
  const courses = report.courses || {};
  const assigned = (courses.active || 0) + (courses.completed || 0);
  const groups = areaGroups(report.matrix?.columns || []);
  const cargos = [...new Set((report.matrix?.rows || []).map(row => row.cargo))];
  const cargoCell = (cargo, group) => {
    const scores = report.matrix.rows.filter(row => row.cargo === cargo).map(row => personAreaCell(row, group).score).filter(Number.isFinite);
    return scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null;
  };
  const pages = groups.length ? 2 : 1;
  const meta = { company, cut, author, total: pages };

  return ReactDOM.createPortal(
    <div className="report-print" ref={ref} role="dialog" aria-modal="true" aria-label="Informe para imprimir" tabIndex={-1}>
      <div className="report-print__bar">
        <Button iconLeft={<Printer size={14} />} onClick={() => window.print()}>Imprimir o guardar PDF</Button>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
      </div>
      <Page {...meta} number={1}>
        <h2>{average === null ? 'El equipo aún no tiene diagnósticos' : gap > 0 ? `El equipo está en ${average}%, a ${gap} ${gap === 1 ? 'punto' : 'puntos'} de la meta` : `El equipo está en ${average}%, sobre la meta de ${threshold}%`}</h2>
        <div className="report-page__bar" aria-hidden="true">{['goal', 'improve', 'attention', 'none'].filter(key => buckets[key] > 0).map(key => <span key={key} className={`is-${key}`} style={{ flexGrow: buckets[key] }} />)}</div>
        <p className="report-page__counts"><span>{buckets.goal} en meta</span><span>{buckets.improve} por mejorar</span><span>{buckets.attention} requiere atención</span><span>{buckets.none} sin diagnóstico</span></p>
        <p>{report.summary.assessed} de {report.summary.people} personas respondieron.{courses.completionRate !== null && courses.completionRate !== undefined && ` Finalización de cursos: ${courses.completionRate}% (${courses.completed} de ${assigned}).`}</p>
        {rows.length > 0 && <>
          <h3>Prioridades</h3>
          <table><thead><tr><th>Competencia</th><th>Área</th><th>Alcance</th></tr></thead>
            <tbody>{rows.map((row, index) => <tr key={row.id}><th scope="row">{index + 1}. {row.name}</th><td>{row.area}</td><td>{row.below} de {row.people} bajo la meta</td></tr>)}</tbody></table>
        </>}
        {(report.areas || []).length > 0 && <>
          <h3>Resultado por área</h3>
          <table><thead><tr><th>Área</th><th>Promedio</th><th>Meta</th><th>Con brechas</th></tr></thead>
            <tbody>{report.areas.map(area => <tr key={area.name}><th scope="row">{area.name}</th><td>{area.current}%</td><td>{threshold}%</td><td>{area.peopleBelow}</td></tr>)}</tbody></table>
        </>}
      </Page>
      {pages === 2 && <Page {...meta} number={2}>
        <h3>Mapa de competencias por cargo</h3>
        <table className="report-page__map"><thead><tr><th>Cargo</th>{groups.map(group => <th key={group.area}>{group.area}</th>)}</tr></thead>
          <tbody>{cargos.map(cargo => <tr key={cargo}><th scope="row">{cargo}</th>{groups.map(group => {
            const score = cargoCell(cargo, group);
            return <td key={group.area}><span className={score === null ? 'is-empty' : `mr-tone--${toneOf(score)}`}>{score === null ? '—' : `${score}%`}{score !== null && score < threshold ? ' ▾' : ''}</span></td>;
          })}</tr>)}</tbody></table>
      </Page>}
    </div>,
    document.body,
  );
}
