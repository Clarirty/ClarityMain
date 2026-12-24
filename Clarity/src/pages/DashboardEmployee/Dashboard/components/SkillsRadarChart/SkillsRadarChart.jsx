import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table2 } from 'lucide-react';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { SectionBlock } from '@/components/layout';

/**
 * Radar de competencias: tu último resultado (línea continua) contra la meta (punteada). El anterior queda en la tabla.
 * La leyenda es propia y hay una tabla con los mismos datos para quien no lee la gráfica.
 */
const COMPACT_QUERY = '(max-width: 560px)';
const useCompact = () => {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(COMPACT_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia?.(COMPACT_QUERY);
    if (!media) return undefined;
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return Boolean(compact);
};

const SkillsRadarChart = ({ data, threshold = 70 }) => {
  const [showTable, setShowTable] = useState(false);
  const compact = useCompact();
  const hasPrevious = data.some(item => item.B !== null && item.B !== undefined);
  // La meta es la nota de referencia del diagnóstico, igual para todas las competencias.
  const points = data.map(item => ({ ...item, meta: threshold }));

  return (
    <SectionBlock title="Tus competencias" action={<Link to="/employee/rendimiento">Ver rendimiento</Link>}>
      <div className="panel-card skills-radar-card">
        {data.length ? <>
          <div className="skills-radar-card__plot" role="img" aria-label="Radar de tus competencias evaluadas">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius={compact ? '44%' : '68%'} data={points}>
                <PolarGrid stroke="var(--border-default)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-secondary)', fontSize: compact ? 11 : 13 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="Tu nivel" dataKey="A" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
                <Radar name="Meta" dataKey="meta" stroke="var(--warning)" fill="none" strokeWidth={1.5} strokeDasharray="4 3" isAnimationActive={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <ul className="chart-legend">
            <li><span className="chart-legend__line chart-legend__line--mine" />Tu nivel</li>
            <li><span className="chart-legend__line chart-legend__line--goal" />Meta {threshold} % (línea punteada)</li>
          </ul>
          <button type="button" className="skills-radar-card__toggle" aria-expanded={showTable} onClick={() => setShowTable(value => !value)}>
            <Table2 size={16} aria-hidden="true" />{showTable ? 'Ocultar tabla' : 'Ver datos en tabla'}
          </button>
          {showTable && (
            <table className="data-mini-table">
              <thead><tr><th scope="col">Competencia</th><th scope="col">Último examen</th>{hasPrevious && <th scope="col">Anterior</th>}</tr></thead>
              <tbody>
                {data.map(item => (
                  <tr key={item.subject}>
                    <th scope="row">{item.subject}</th>
                    <td>{item.A} %</td>
                    {hasPrevious && <td>{item.B === null || item.B === undefined ? '—' : `${item.B} %`}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </> : <div className="dashboard-data-empty">Completa un diagnóstico para ver resultados por competencia.</div>}
      </div>
    </SectionBlock>
  );
};

export default SkillsRadarChart;
