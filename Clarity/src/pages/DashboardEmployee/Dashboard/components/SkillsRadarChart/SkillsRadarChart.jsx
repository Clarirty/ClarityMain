import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table2 } from 'lucide-react';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { SectionBlock } from '@/components/layout';

/**
 * Radar de competencias: último examen (línea continua) contra el anterior (punteada).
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

const SkillsRadarChart = ({ data }) => {
  const [showTable, setShowTable] = useState(false);
  const compact = useCompact();
  const hasPrevious = data.some(item => item.B !== null && item.B !== undefined);

  return (
    <SectionBlock title="Tus competencias" action={<Link to="/employee/rendimiento">Ver rendimiento</Link>}>
      <div className="panel-card skills-radar-card">
        {data.length ? <>
          <div className="skills-radar-card__plot" role="img" aria-label="Radar de tus competencias evaluadas">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius={compact ? '52%' : '68%'} data={data}>
                <PolarGrid stroke="var(--border-default)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-secondary)', fontSize: compact ? 11 : 13 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                {hasPrevious && <Radar name="Examen anterior" dataKey="B" stroke="var(--ink-400)" fill="none" strokeWidth={1.5} strokeDasharray="4 3" isAnimationActive={false} />}
                <Radar name="Último examen" dataKey="A" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <ul className="chart-legend">
            <li><span className="chart-legend__line" style={{ background: 'var(--chart-1)' }} />Último examen</li>
            {hasPrevious && <li><span className="chart-legend__line chart-legend__line--dashed" />Examen anterior (línea punteada)</li>}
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
